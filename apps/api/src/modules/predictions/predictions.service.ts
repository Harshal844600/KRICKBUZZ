import {
  isOverLocked,
  scorePrediction,
  type PredictionBucket,
  type PredictionRecord,
} from '@krikbuzz/shared';
import type { DatabaseClient, DbQueryable } from '../../db/client.js';
import { AppError } from '../../middleware/errors.js';

interface PredictionDbRow {
  id: string;
  user_id: string;
  match_id: string;
  innings_id: string;
  cycle: number;
  innings_number: number;
  over_number: number;
  bucket: PredictionBucket;
  points: number;
  status: 'pending' | 'scored' | 'void';
  created_at: Date | string;
  scored_at: Date | string | null;
  actual_runs?: number | null;
  actual_bucket?: PredictionBucket | null;
}

function mapPrediction(row: PredictionDbRow): PredictionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    matchId: row.match_id,
    inningsId: row.innings_id,
    cycle: Number(row.cycle),
    inningsNumber: Number(row.innings_number),
    overNumber: Number(row.over_number),
    bucket: row.bucket,
    points: Number(row.points),
    status: row.status,
    actualRuns: row.actual_runs !== undefined && row.actual_runs !== null ? Number(row.actual_runs) : null,
    actualBucket: row.actual_bucket ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    scoredAt: row.scored_at
      ? row.scored_at instanceof Date
        ? row.scored_at.toISOString()
        : String(row.scored_at)
      : null,
  };
}

export interface ScoredOverSummary {
  scoredCount: number;
  overNumber: number;
  inningsNumber: number;
  actualRuns: number;
}

export class PredictionsService {
  constructor(private readonly db: DatabaseClient) {}

  /**
   * Atomically submits a fan's over prediction while locking the parent match row
   * (`FOR UPDATE`), eliminating any race condition with the simulator starting the over.
   */
  async submitPrediction(input: {
    userId: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord> {
    return this.db.withTransaction(async (tx) => {
      // Lock the exact same row the simulator locks when inserting a ball
      const matchRes = await tx.query<{
        id: string;
        status: string;
        current_cycle: number;
        max_overs: number;
        team_a_id: string;
        team_b_id: string;
      }>(
        `SELECT id, status, current_cycle, max_overs, team_a_id, team_b_id
         FROM public.matches WHERE id = $1 FOR UPDATE`,
        [input.matchId],
      );
      const match = matchRes.rows[0];
      if (!match) {
        throw new AppError(404, `Match '${input.matchId}' not found`, 'MATCH_NOT_FOUND');
      }
      if (match.status === 'completed') {
        throw new AppError(409, 'Match is completed; predictions are closed', 'MATCH_COMPLETED');
      }
      if (input.over < 1 || input.over > Number(match.max_overs)) {
        throw new AppError(
          400,
          `Target over must be between 1 and ${match.max_overs}`,
          'INVALID_OVER',
        );
      }

      const cycle = Number(match.current_cycle);

      // Ensure innings row exists (allow predicting innings 2 before innings 1 finishes)
      let innRes = await tx.query<{ id: string; status: string }>(
        `SELECT id, status FROM public.innings
         WHERE match_id = $1 AND cycle = $2 AND innings_number = $3`,
        [input.matchId, cycle, input.innings],
      );

      let inningsRow = innRes.rows[0];
      if (!inningsRow && input.innings === 2) {
        const firstInn = await tx.query<{ batting_team_id: string; bowling_team_id: string }>(
          `SELECT batting_team_id, bowling_team_id FROM public.innings
           WHERE match_id = $1 AND cycle = $2 AND innings_number = 1`,
          [input.matchId, cycle],
        );
        const batTeam = firstInn.rows[0]?.bowling_team_id ?? match.team_b_id;
        const bowlTeam = firstInn.rows[0]?.batting_team_id ?? match.team_a_id;
        const created = await tx.query<{ id: string; status: string }>(
          `INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, status)
           VALUES ($1, $2, 2, $3, $4, 'scheduled')
           ON CONFLICT (match_id, cycle, innings_number) DO UPDATE SET status = public.innings.status
           RETURNING id, status`,
          [input.matchId, cycle, batTeam, bowlTeam],
        );
        inningsRow = created.rows[0];
      }

      if (!inningsRow) {
        throw new AppError(404, 'Target innings does not exist', 'INNINGS_NOT_FOUND');
      }
      if (inningsRow.status === 'completed') {
        throw new AppError(409, 'Target innings is already completed', 'INNINGS_COMPLETED');
      }

      // Check if even 1 delivery has been recorded in the target over (strict lock check)
      const countRes = await tx.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM public.balls
         WHERE innings_id = $1 AND over_number = $2`,
        [inningsRow.id, input.over],
      );
      if (isOverLocked(Number(countRes.rows[0]?.count ?? 0))) {
        throw new AppError(
          409,
          `Predictions for innings ${input.innings}, over ${input.over} are locked because the over has already started.`,
          'PREDICTION_LOCKED',
        );
      }

      // Duplicate check (backed by UNIQUE constraint too)
      const dupRes = await tx.query<{ id: string }>(
        `SELECT id FROM public.predictions
         WHERE user_id = $1 AND match_id = $2 AND cycle = $3
           AND innings_number = $4 AND over_number = $5`,
        [input.userId, input.matchId, cycle, input.innings, input.over],
      );
      if (dupRes.rows.length > 0) {
        throw new AppError(
          409,
          `You have already predicted innings ${input.innings}, over ${input.over}.`,
          'DUPLICATE_PREDICTION',
        );
      }

      const inserted = await tx.query<PredictionDbRow>(
        `INSERT INTO public.predictions
           (user_id, match_id, innings_id, cycle, innings_number, over_number, bucket, status, points)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', 0)
         RETURNING *`,
        [input.userId, input.matchId, inningsRow.id, cycle, input.innings, input.over, input.bucket],
      );

      return mapPrediction(inserted.rows[0]!);
    });
  }

  /**
   * Scores all pending predictions for a completed over inside an existing DB transaction.
   */
  async scoreCompletedOverInTx(
    tx: DbQueryable,
    params: {
      matchId: string;
      inningsId: string;
      cycle: number;
      inningsNumber: number;
      overNumber: number;
      actualRuns: number;
    },
  ): Promise<ScoredOverSummary> {
    const pendingRes = await tx.query<PredictionDbRow>(
      `SELECT * FROM public.predictions
       WHERE match_id = $1 AND innings_id = $2 AND cycle = $3
         AND innings_number = $4 AND over_number = $5 AND status = 'pending'`,
      [params.matchId, params.inningsId, params.cycle, params.inningsNumber, params.overNumber],
    );

    if (pendingRes.rows.length === 0) {
      return {
        scoredCount: 0,
        overNumber: params.overNumber,
        inningsNumber: params.inningsNumber,
        actualRuns: params.actualRuns,
      };
    }

    for (const pred of pendingRes.rows) {
      const scored = scorePrediction(pred.bucket, params.actualRuns);
      await tx.query(
        `UPDATE public.predictions
         SET points = $1, status = 'scored', scored_at = NOW()
         WHERE id = $2`,
        [scored.points, pred.id],
      );
      await tx.query(
        `INSERT INTO public.prediction_results
           (prediction_id, match_id, innings_id, actual_runs, actual_bucket, outcome, points_awarded)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (prediction_id) DO NOTHING`,
        [
          pred.id,
          params.matchId,
          params.inningsId,
          params.actualRuns,
          scored.actualBucket,
          scored.outcome,
          scored.points,
        ],
      );
    }

    return {
      scoredCount: pendingRes.rows.length,
      overNumber: params.overNumber,
      inningsNumber: params.inningsNumber,
      actualRuns: params.actualRuns,
    };
  }

  /**
   * Voids any pending predictions for future overs that never started when an innings ends early.
   */
  async voidUnplayedOversInTx(
    tx: DbQueryable,
    params: { matchId: string; inningsId: string; lastPlayedOver: number },
  ): Promise<void> {
    await tx.query(
      `UPDATE public.predictions
       SET status = 'void', scored_at = NOW()
       WHERE match_id = $1 AND innings_id = $2 AND status = 'pending' AND over_number > $3`,
      [params.matchId, params.inningsId, params.lastPlayedOver],
    );
  }

  async getUserPredictions(userId: string, matchId?: string): Promise<PredictionRecord[]> {
    const params: unknown[] = [userId];
    let sql = `
      SELECT p.*, r.actual_runs, r.actual_bucket
      FROM public.predictions p
      LEFT JOIN public.prediction_results r ON r.prediction_id = p.id
      WHERE p.user_id = $1
    `;
    if (matchId) {
      params.push(matchId);
      sql += ` AND p.match_id = $${params.length}`;
    }
    sql += ' ORDER BY p.created_at DESC LIMIT 100';
    const res = await this.db.query<PredictionDbRow>(sql, params);
    return res.rows.map(mapPrediction);
  }

  async getUserStats(userId: string): Promise<{
    totalPoints: number;
    totalPredictions: number;
    scoredPredictions: number;
    correctPredictions: number;
    adjacentPredictions: number;
    accuracyPercent: number;
  }> {
    const res = await this.db.query<{
      total_points: string;
      total_predictions: string;
      scored_predictions: string;
      correct_predictions: string;
      adjacent_predictions: string;
    }>(
      `SELECT
         COALESCE(SUM(points), 0)::text AS total_points,
         COUNT(*)::text AS total_predictions,
         COALESCE(SUM(CASE WHEN status = 'scored' THEN 1 ELSE 0 END), 0)::text AS scored_predictions,
         COALESCE(SUM(CASE WHEN status = 'scored' AND points = 10 THEN 1 ELSE 0 END), 0)::text AS correct_predictions,
         COALESCE(SUM(CASE WHEN status = 'scored' AND points = 3 THEN 1 ELSE 0 END), 0)::text AS adjacent_predictions
       FROM public.predictions
       WHERE user_id = $1`,
      [userId],
    );
    const r = res.rows[0]!;
    const scored = Number(r.scored_predictions);
    const correct = Number(r.correct_predictions);
    return {
      totalPoints: Number(r.total_points),
      totalPredictions: Number(r.total_predictions),
      scoredPredictions: scored,
      correctPredictions: correct,
      adjacentPredictions: Number(r.adjacent_predictions),
      accuracyPercent: scored > 0 ? Number(((correct * 100) / scored).toFixed(1)) : 0,
    };
  }
}

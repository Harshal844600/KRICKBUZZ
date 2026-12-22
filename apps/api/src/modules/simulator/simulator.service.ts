import crypto from 'node:crypto';
import {
  ballRecordToEvent,
  computeInningsScoreboard,
  generateNextDelivery,
  type BallEvent,
  type BallRecord,
  type InningsScoreboard,
  type MatchScoreboard,
} from '@krikbuzz/shared';
import type { AppConfig } from '../../config/env.js';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { MatchesRepository } from '../matches/matches.repository.js';
import type { PredictionsService } from '../predictions/predictions.service.js';
import type { LeaderboardService } from '../leaderboard/leaderboard.service.js';
import type { CommentaryService } from '../ai/commentary.service.js';
import type { InningsSummaryService } from '../ai/summary.service.js';
import { logger } from '../../config/logger.js';
import { metrics } from '../../config/metrics.js';
import { AppError } from '../../middleware/errors.js';

const LEASE_TTL_MS = 15_000;
const LEASE_RENEW_MS = 5_000;

interface SimulatorInstanceState {
  matchId: string;
  intervalMs: number;
  running: boolean;
  timer: NodeJS.Timeout | null;
  renewTimer: NodeJS.Timeout | null;
  tickInFlight: boolean;
  lastTickAt: string | null;
  leaseMode: 'redis' | 'postgres';
}

/**
 * Centralized, crash-recoverable cricket match simulator.
 * - Guarantees single active instance via Redis lease + PostgreSQL lease row
 * - Strictly persists before broadcasting (never waits for AI commentary)
 * - Maintains globally increasing sequence numbers across infinite demo cycles
 * - Scores completed over predictions atomically inside the ball transaction
 */
export class SimulatorService {
  readonly ownerId = `sim-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  private active = new Map<string, SimulatorInstanceState>();

  constructor(
    private readonly db: DatabaseClient,
    private readonly redis: RedisBusService,
    private readonly config: AppConfig,
    private readonly matchesRepo: MatchesRepository,
    private readonly predictionsService: PredictionsService,
    private readonly leaderboardService: LeaderboardService,
    private readonly commentaryService: CommentaryService,
    private readonly summaryService: InningsSummaryService,
  ) {}

  private leaseKey(matchId: string): string {
    return `krikbuzz:sim:lock:${matchId}`;
  }

  private async tryAcquireDistributedLease(matchId: string): Promise<'redis' | 'postgres' | null> {
    // 1. Redis lease (primary distributed mutex across backend replicas)
    const gotRedis = await this.redis.acquireLease(this.leaseKey(matchId), this.ownerId, LEASE_TTL_MS);
    if (!gotRedis) return null;

    // 2. PostgreSQL lease (secondary durable mutex protecting even if Redis is local/degraded)
    const expiresIso = new Date(Date.now() + LEASE_TTL_MS).toISOString();
    const dbRes = await this.db.query<{ id: string }>(
      `UPDATE public.matches
       SET sim_owner_id = $2,
           sim_lease_expires_at = $3::timestamptz,
           sim_running = TRUE
       WHERE id = $1
         AND (sim_owner_id IS NULL OR sim_owner_id = $2 OR sim_lease_expires_at < NOW())
       RETURNING id`,
      [matchId, this.ownerId, expiresIso],
    );
    if (dbRes.rows.length === 0) {
      await this.redis.releaseLease(this.leaseKey(matchId), this.ownerId);
      return null;
    }

    return this.redis.busMode === 'redis' && this.redis.isRedisConnected() ? 'redis' : 'postgres';
  }

  private async renewDistributedLease(matchId: string): Promise<boolean> {
    const okRedis = await this.redis.renewLease(this.leaseKey(matchId), this.ownerId, LEASE_TTL_MS);
    const expiresIso = new Date(Date.now() + LEASE_TTL_MS).toISOString();
    const dbRes = await this.db.query<{ id: string }>(
      `UPDATE public.matches
       SET sim_lease_expires_at = $3::timestamptz
       WHERE id = $1 AND sim_owner_id = $2
       RETURNING id`,
      [matchId, this.ownerId, expiresIso],
    );
    return okRedis && dbRes.rows.length > 0;
  }

  private async releaseDistributedLease(matchId: string): Promise<void> {
    await this.db.query(
      `UPDATE public.matches
       SET sim_owner_id = NULL, sim_lease_expires_at = NULL, sim_running = FALSE
       WHERE id = $1 AND sim_owner_id = $2`,
      [matchId, this.ownerId],
    );
    await this.redis.releaseLease(this.leaseKey(matchId), this.ownerId);
  }

  async start(matchId: string, intervalMs?: number): Promise<{ started: boolean; status: string }> {
    const match = await this.matchesRepo.getMatchRow(matchId);
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    const existing = this.active.get(matchId);
    if (existing?.running) {
      if (intervalMs && intervalMs !== existing.intervalMs) {
        existing.intervalMs = intervalMs;
        if (existing.timer) clearInterval(existing.timer);
        existing.timer = setInterval(() => {
          void this.safeTick(matchId);
        }, intervalMs);
      }
      return { started: true, status: 'already_running' };
    }

    const leaseMode = await this.tryAcquireDistributedLease(matchId);
    if (!leaseMode) {
      logger.info('Simulator lease already held by another instance; skipping duplicate start', {
        scope: 'simulator',
        matchId,
      });
      return { started: false, status: 'lease_held_elsewhere' };
    }

    const tickInterval = intervalMs ?? this.config.simulatorBallIntervalMs;
    const state: SimulatorInstanceState = {
      matchId,
      intervalMs: tickInterval,
      running: true,
      timer: null,
      renewTimer: null,
      tickInFlight: false,
      lastTickAt: null,
      leaseMode,
    };

    state.renewTimer = setInterval(() => {
      void this.renewDistributedLease(matchId).then((ok) => {
        if (!ok) {
          logger.warn('Lost simulator lease; stopping local loop', { scope: 'simulator', matchId });
          void this.stop(matchId);
        }
      });
    }, LEASE_RENEW_MS);

    state.timer = setInterval(() => {
      void this.safeTick(matchId);
    }, tickInterval);

    this.active.set(matchId, state);
    logger.info('Simulator started', {
      scope: 'simulator',
      matchId,
      intervalMs: tickInterval,
      ownerId: this.ownerId,
      leaseMode,
    });

    // Deliver first ball promptly after start if match has no balls yet
    if (Number(match.last_seq) === 0) {
      void this.safeTick(matchId);
    }

    return { started: true, status: 'running' };
  }

  async stop(matchId: string): Promise<{ stopped: boolean }> {
    const state = this.active.get(matchId);
    if (state) {
      state.running = false;
      if (state.timer) clearInterval(state.timer);
      if (state.renewTimer) clearInterval(state.renewTimer);
      this.active.delete(matchId);
    }
    await this.releaseDistributedLease(matchId);
    logger.info('Simulator stopped', { scope: 'simulator', matchId });
    return { stopped: true };
  }

  async restart(matchId: string, intervalMs?: number): Promise<{ started: boolean; status: string }> {
    await this.stop(matchId);
    return this.start(matchId, intervalMs);
  }

  async getStatus(matchId: string): Promise<{
    matchId: string;
    running: boolean;
    ownerId: string | null;
    intervalMs: number;
    cycle: number;
    lastSeq: number;
    lastTickAt: string | null;
    leaseMode: 'redis' | 'postgres';
  }> {
    const match = await this.db.query<{
      sim_owner_id: string | null;
      sim_running: boolean;
      current_cycle: number;
      last_seq: number;
    }>('SELECT sim_owner_id, sim_running, current_cycle, last_seq FROM public.matches WHERE id = $1', [
      matchId,
    ]);
    const local = this.active.get(matchId);
    const row = match.rows[0];
    return {
      matchId,
      running: Boolean(local?.running || row?.sim_running),
      ownerId: row?.sim_owner_id ?? (local ? this.ownerId : null),
      intervalMs: local?.intervalMs ?? this.config.simulatorBallIntervalMs,
      cycle: Number(row?.current_cycle ?? 1),
      lastSeq: Number(row?.last_seq ?? 0),
      lastTickAt: local?.lastTickAt ?? null,
      leaseMode: local?.leaseMode ?? (this.redis.isRedisConnected() ? 'redis' : 'postgres'),
    };
  }

  private async safeTick(matchId: string): Promise<void> {
    const state = this.active.get(matchId);
    if (!state || !state.running || state.tickInFlight) return;
    state.tickInFlight = true;
    try {
      await this.stepOnce(matchId);
      state.lastTickAt = new Date().toISOString();
    } catch (err) {
      logger.error('Simulator tick failed', { scope: 'simulator', matchId, error: err });
    } finally {
      state.tickInFlight = false;
    }
  }

  /**
   * Executes one atomic delivery step (or starts a new innings / new cycle when needed).
   * Safe to invoke manually by admin tests or automatically on timer interval.
   */
  async stepOnce(matchId: string): Promise<BallEvent | null> {
    const stepStartedAt = Date.now();
    interface TxOutput {
      ballEvent: BallEvent;
      ballId: string;
      battingTeamName: string;
      bowlingTeamName: string;
      scoreboard: MatchScoreboard;
      scoredOver: { scoredCount: number; overNumber: number; inningsNumber: number } | null;
      completedInnings: InningsScoreboard | null;
      cycleStarted: number | null;
      matchCompletedResult: string | null;
      inningsTransitionedTo: number | null;
    }

    const output = await this.db.withTransaction<TxOutput | null>(async (tx) => {
      // Strict row lock matching prediction submissions (zero race window!)
      const lockRes = await tx.query<{
        id: string;
        current_cycle: number;
        max_overs: number;
        last_seq: number;
        team_a_id: string;
        team_b_id: string;
        status: string;
      }>(
        `SELECT id, current_cycle, max_overs, last_seq, team_a_id, team_b_id, status
         FROM public.matches WHERE id = $1 FOR UPDATE`,
        [matchId],
      );
      const match = lockRes.rows[0];
      if (!match) {
        throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
      }

      const ctx = await this.matchesRepo.loadHydratedContext(matchId, Number(match.current_cycle), tx);
      const cycle = Number(match.current_cycle);

      // Find active live innings (or create innings 1 if missing)
      let currentInnRow =
        ctx.inningsRows.find((i) => i.status === 'live') ??
        ctx.inningsRows.find((i) => i.status === 'scheduled');

      if (!currentInnRow) {
        // Start a brand-new demonstration cycle while keeping globally increasing seq!
        const nextCycle = cycle + 1;
        const created = await tx.query<{
          id: string;
          match_id: string;
          cycle: number;
          innings_number: number;
          batting_team_id: string;
          bowling_team_id: string;
          target_runs: number | null;
          status: 'scheduled' | 'live' | 'completed';
        }>(
          `INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, status)
           VALUES ($1, $2, 1, $3, $4, 'live')
           RETURNING *`,
          [matchId, nextCycle, match.team_a_id, match.team_b_id],
        );
        await tx.query(
          `UPDATE public.matches
           SET current_cycle = $2, current_innings_id = $3, status = 'live',
               result_text = NULL, started_at = NOW(), completed_at = NULL
           WHERE id = $1`,
          [matchId, nextCycle, created.rows[0]!.id],
        );
        return null; // Next tick delivers ball 1 of new cycle cleanly (broadcasts notice below)
      }

      if (currentInnRow.status === 'scheduled') {
        await tx.query(`UPDATE public.innings SET status = 'live' WHERE id = $1`, [
          currentInnRow.id,
        ]);
        await tx.query(
          `UPDATE public.matches SET current_innings_id = $2, status = 'live' WHERE id = $1`,
          [matchId, currentInnRow.id],
        );
      }

      const battingIsA = currentInnRow.batting_team_id === ctx.teamA.id;
      const battingTeam = battingIsA ? ctx.teamA : ctx.teamB;
      const bowlingTeam = battingIsA ? ctx.teamB : ctx.teamA;
      const battingSquad = battingIsA ? ctx.teamAPlayers : ctx.teamBPlayers;
      const bowlingSquad = battingIsA ? ctx.teamBPlayers : ctx.teamAPlayers;

      const innBalls = ctx.balls.filter((b) => b.inningsId === currentInnRow!.id);
      const beforeState = computeInningsScoreboard({
        inningsNumber: Number(currentInnRow.innings_number),
        battingTeam,
        bowlingTeam,
        battingSquad,
        bowlingSquad,
        balls: innBalls,
        maxOvers: Number(match.max_overs),
        targetRuns: currentInnRow.target_runs !== null ? Number(currentInnRow.target_runs) : null,
        status: 'live',
      });

      if (beforeState.isComplete) {
        await tx.query(`UPDATE public.innings SET status = 'completed' WHERE id = $1`, [
          currentInnRow.id,
        ]);
        return null;
      }

      const generated = generateNextDelivery({
        inningsState: beforeState,
        previousBallsInInnings: innBalls,
        battingSquad,
        bowlingSquad,
      });

      // Atomically allocate next monotonically increasing sequence number
      const seqRes = await tx.query<{ last_seq: number }>(
        `UPDATE public.matches SET last_seq = last_seq + 1, status = 'live' WHERE id = $1 RETURNING last_seq`,
        [matchId],
      );
      const nextSeq = Number(seqRes.rows[0]!.last_seq);
      const timestamp = new Date().toISOString();

      const insertedBall = await tx.query<{ id: string }>(
        `INSERT INTO public.balls (
           match_id, innings_id, cycle, innings_number, seq, over_number, ball_number,
           batter_id, non_striker_id, bowler_id, batter_runs, extras, extra_type,
           total_runs, wicket, wicket_type, dismissed_player_id, legal_delivery, timestamp
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::timestamptz)
         RETURNING id`,
        [
          matchId,
          currentInnRow.id,
          cycle,
          Number(currentInnRow.innings_number),
          nextSeq,
          generated.overNumber,
          generated.ballNumber,
          generated.batterId,
          generated.nonStrikerId,
          generated.bowlerId,
          generated.batterRuns,
          generated.extras,
          generated.extraType,
          generated.totalRuns,
          generated.wicket,
          generated.wicketType,
          generated.dismissedPlayerId,
          generated.legalDelivery,
          timestamp,
        ],
      );

      const newBallRecord: BallRecord = {
        id: insertedBall.rows[0]!.id,
        matchId,
        inningsId: currentInnRow.id,
        cycle,
        inningsNumber: Number(currentInnRow.innings_number),
        seq: nextSeq,
        ...generated,
        timestamp,
      };

      const afterInnBalls = [...innBalls, newBallRecord];
      const afterState = computeInningsScoreboard({
        inningsNumber: Number(currentInnRow.innings_number),
        battingTeam,
        bowlingTeam,
        battingSquad,
        bowlingSquad,
        balls: afterInnBalls,
        maxOvers: Number(match.max_overs),
        targetRuns: currentInnRow.target_runs !== null ? Number(currentInnRow.target_runs) : null,
        status: 'live',
      });

      // Score pending predictions if this over just completed (or innings ended mid-over!)
      const thisOver = afterState.oversBreakdown.find((o) => o.overNumber === generated.overNumber);
      let scoredOver: TxOutput['scoredOver'] = null;
      if (thisOver && (thisOver.isComplete || afterState.isComplete)) {
        const res = await this.predictionsService.scoreCompletedOverInTx(tx, {
          matchId,
          inningsId: currentInnRow.id,
          cycle,
          inningsNumber: Number(currentInnRow.innings_number),
          overNumber: generated.overNumber,
          actualRuns: thisOver.runs,
        });
        if (res.scoredCount > 0) {
          scoredOver = {
            scoredCount: res.scoredCount,
            overNumber: res.overNumber,
            inningsNumber: res.inningsNumber,
          };
        }
      }

      let completedInnings: InningsScoreboard | null = null;
      let cycleStarted: number | null = null;
      let matchCompletedResult: string | null = null;
      let inningsTransitionedTo: number | null = null;

      if (afterState.isComplete) {
        completedInnings = afterState;
        await tx.query(`UPDATE public.innings SET status = 'completed' WHERE id = $1`, [
          currentInnRow.id,
        ]);
        await this.predictionsService.voidUnplayedOversInTx(tx, {
          matchId,
          inningsId: currentInnRow.id,
          lastPlayedOver: generated.overNumber,
        });

        if (Number(currentInnRow.innings_number) === 1) {
          // Create or activate innings 2 with target = first innings runs + 1
          const targetRuns = afterState.runs + 1;
          const inn2Res = await tx.query<{ id: string }>(
            `INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, target_runs, status)
             VALUES ($1, $2, 2, $3, $4, $5, 'live')
             ON CONFLICT (match_id, cycle, innings_number)
             DO UPDATE SET target_runs = EXCLUDED.target_runs, status = 'live'
             RETURNING id`,
            [matchId, cycle, bowlingTeam.id, battingTeam.id, targetRuns],
          );
          await tx.query(`UPDATE public.matches SET current_innings_id = $2 WHERE id = $1`, [
            matchId,
            inn2Res.rows[0]!.id,
          ]);
          inningsTransitionedTo = 2;
        } else {
          // Match cycle completed! Compute result, then auto-start next cycle for 'demo'
          const tempScoreboard = await this.matchesRepo.getScoreboard(matchId, cycle, tx);
          matchCompletedResult = tempScoreboard.resultText ?? 'Match Completed';

          if (matchId === 'demo') {
            const nextCycle = cycle + 1;
            const nextInn1 = await tx.query<{ id: string }>(
              `INSERT INTO public.innings (match_id, cycle, innings_number, batting_team_id, bowling_team_id, status)
               VALUES ($1, $2, 1, $3, $4, 'live')
               RETURNING id`,
              [matchId, nextCycle, match.team_a_id, match.team_b_id],
            );
            await tx.query(
              `UPDATE public.matches
               SET current_cycle = $2,
                   current_innings_id = $3,
                   status = 'live',
                   result_text = $4,
                   started_at = NOW(),
                   completed_at = NULL
               WHERE id = $1`,
              [matchId, nextCycle, nextInn1.rows[0]!.id, matchCompletedResult],
            );
            cycleStarted = nextCycle;
          } else {
            await tx.query(
              `UPDATE public.matches
               SET status = 'completed', result_text = $2, completed_at = NOW()
               WHERE id = $1`,
              [matchId, matchCompletedResult],
            );
          }
        }
      }

      const ballEvent = ballRecordToEvent(newBallRecord, ctx.playerNames, {
        runs: afterState.runs,
        wickets: afterState.wickets,
        overs: afterState.overs,
        runRate: afterState.runRate,
      });

      const scoreboard = await this.matchesRepo.getScoreboard(matchId, cycle, tx);
      return {
        ballEvent,
        ballId: newBallRecord.id,
        battingTeamName: battingTeam.name,
        bowlingTeamName: bowlingTeam.name,
        scoreboard,
        scoredOver,
        completedInnings,
        cycleStarted,
        matchCompletedResult,
        inningsTransitionedTo,
      };
    });

    if (!output) {
      return null;
    }

    // PERSIST FIRST -> BROADCAST SECOND (never waits for AI commentary!)
    await this.redis.publishMatchEvent(matchId, output.ballEvent);
    await this.redis.publishMatchEvent(matchId, {
      type: 'scoreboard',
      matchId,
      cycle: output.ballEvent.cycle,
      scoreboard: output.scoreboard,
      timestamp: new Date().toISOString(),
    });
    metrics.ballsPublishedTotal.inc({ matchId });
    metrics.ballPublishDurationMs.observe(Date.now() - stepStartedAt, { matchId });

    // Queue asynchronous AI commentary (non-blocking)
    this.commentaryService.enqueue({
      ballId: output.ballId,
      event: output.ballEvent,
      battingTeamName: output.battingTeamName,
      bowlingTeamName: output.bowlingTeamName,
    });

    // Broadcast updated leaderboard immediately when predictions are scored
    if (output.scoredOver) {
      const lb = await this.leaderboardService.getLeaderboard(matchId);
      await this.redis.publishMatchEvent(matchId, {
        type: 'leaderboard',
        matchId,
        over: output.scoredOver.overNumber,
        innings: output.scoredOver.inningsNumber,
        entries: lb.entries,
        timestamp: new Date().toISOString(),
      });
    }

    // Schedule async AI innings summary on innings completion
    if (output.completedInnings) {
      this.summaryService.scheduleSummary(matchId, output.ballEvent.cycle, output.completedInnings);
      await this.redis.publishMatchEvent(matchId, {
        type: 'system',
        matchId,
        event: 'innings_completed',
        message: `Innings ${output.completedInnings.inningsNumber} completed: ${output.completedInnings.battingTeamName} ${output.completedInnings.runs}/${output.completedInnings.wickets} (${output.completedInnings.overs})`,
        cycle: output.ballEvent.cycle,
        lastSeq: output.ballEvent.seq,
        timestamp: new Date().toISOString(),
      });
    }

    if (output.inningsTransitionedTo) {
      await this.redis.publishMatchEvent(matchId, {
        type: 'system',
        matchId,
        event: 'innings_started',
        message: `Innings ${output.inningsTransitionedTo} is underway!`,
        cycle: output.ballEvent.cycle,
        lastSeq: output.ballEvent.seq,
        timestamp: new Date().toISOString(),
      });
    }

    if (output.matchCompletedResult) {
      await this.redis.publishMatchEvent(matchId, {
        type: 'system',
        matchId,
        event: 'match_completed',
        message: output.matchCompletedResult,
        cycle: output.ballEvent.cycle,
        lastSeq: output.ballEvent.seq,
        timestamp: new Date().toISOString(),
      });
    }

    if (output.cycleStarted) {
      await this.redis.publishMatchEvent(matchId, {
        type: 'system',
        matchId,
        event: 'cycle_started',
        message: `New demonstration match cycle #${output.cycleStarted} has begun!`,
        cycle: output.cycleStarted,
        lastSeq: output.ballEvent.seq,
        timestamp: new Date().toISOString(),
      });
    }

    return output.ballEvent;
  }

  async shutdown(): Promise<void> {
    const matchIds = [...this.active.keys()];
    for (const id of matchIds) {
      await this.stop(id);
    }
  }
}

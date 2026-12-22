import type { LeaderboardEntry } from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';

export class LeaderboardService {
  constructor(private readonly db: DatabaseClient) {}

  /**
   * Returns deterministic, paginated leaderboard rankings for a match.
   * Tie-breaking: totalPoints DESC, correctPredictions DESC, accuracyPercent DESC,
   * totalPredictions ASC (fewer guesses), username ASC.
   */
  async getLeaderboard(
    matchId: string,
    options?: { page?: number; limit?: number; cycle?: number },
  ): Promise<{ entries: LeaderboardEntry[]; total: number; page: number; limit: number }> {
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 50;
    const offset = (page - 1) * limit;

    const params: unknown[] = [matchId];
    let cycleFilter = '';
    if (options?.cycle !== undefined) {
      params.push(options.cycle);
      cycleFilter = `AND pr.cycle = $${params.length}`;
    }

    const res = await this.db.query<{
      user_id: string;
      username: string;
      avatar_url: string | null;
      total_points: string;
      correct_predictions: string;
      adjacent_predictions: string;
      scored_predictions: string;
      total_predictions: string;
    }>(
      `SELECT
         p.id AS user_id,
         p.name AS username,
         p.avatar_url,
         COALESCE(SUM(CASE WHEN pr.status = 'scored' THEN pr.points ELSE 0 END), 0)::text AS total_points,
         COALESCE(SUM(CASE WHEN pr.status = 'scored' AND pr.points = 10 THEN 1 ELSE 0 END), 0)::text AS correct_predictions,
         COALESCE(SUM(CASE WHEN pr.status = 'scored' AND pr.points = 3 THEN 1 ELSE 0 END), 0)::text AS adjacent_predictions,
         COALESCE(SUM(CASE WHEN pr.status = 'scored' THEN 1 ELSE 0 END), 0)::text AS scored_predictions,
         COUNT(pr.id)::text AS total_predictions
       FROM public.predictions pr
       JOIN public.profiles p ON p.id = pr.user_id
       WHERE pr.match_id = $1 ${cycleFilter}
       GROUP BY p.id, p.name, p.avatar_url`,
      params,
    );

    const ranked: LeaderboardEntry[] = res.rows
      .map((r) => {
        const totalPoints = Number(r.total_points);
        const correctPredictions = Number(r.correct_predictions);
        const adjacentPredictions = Number(r.adjacent_predictions);
        const scoredPredictions = Number(r.scored_predictions);
        const totalPredictions = Number(r.total_predictions);
        const accuracyPercent =
          scoredPredictions > 0
            ? Number(((correctPredictions * 100) / scoredPredictions).toFixed(1))
            : 0;
        return {
          rank: 0,
          userId: r.user_id,
          username: r.username,
          avatarUrl: r.avatar_url,
          totalPoints,
          correctPredictions,
          adjacentPredictions,
          totalPredictions,
          accuracyPercent,
        };
      })
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.correctPredictions !== a.correctPredictions) {
          return b.correctPredictions - a.correctPredictions;
        }
        if (b.accuracyPercent !== a.accuracyPercent) {
          return b.accuracyPercent - a.accuracyPercent;
        }
        if (a.totalPredictions !== b.totalPredictions) {
          return a.totalPredictions - b.totalPredictions;
        }
        return a.username.localeCompare(b.username);
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return {
      entries: ranked.slice(offset, offset + limit),
      total: ranked.length,
      page,
      limit,
    };
  }
}

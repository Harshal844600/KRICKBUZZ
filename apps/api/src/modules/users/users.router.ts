import { Router } from 'express';
import type { AuthService } from '../auth/auth.service.js';
import type { PredictionsService } from '../predictions/predictions.service.js';
import type { LeaderboardService } from '../leaderboard/leaderboard.service.js';
import { createAuthMiddleware } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errors.js';

export function createUsersRouter(
  authService: AuthService,
  predictionsService: PredictionsService,
  leaderboardService: LeaderboardService,
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(authService);

  router.get(
    '/me/predictions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : undefined;
      const predictions = await predictionsService.getUserPredictions(req.user!.id, matchId);
      res.status(200).json({ predictions });
    }),
  );

  router.get(
    '/me/stats',
    requireAuth,
    asyncHandler(async (req, res) => {
      const stats = await predictionsService.getUserStats(req.user!.id);
      const demoLb = await leaderboardService.getLeaderboard('demo', { page: 1, limit: 100 });
      const myRank = demoLb.entries.find((e) => e.userId === req.user!.id)?.rank ?? null;
      res.status(200).json({ stats, demoRank: myRank });
    }),
  );

  return router;
}

import { Router } from 'express';
import {
  askQuestionSchema,
  ballsQuerySchema,
  chatMessageSchema,
  createPredictionSchema,
  leaderboardQuerySchema,
  simulateActionSchema,
} from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { MatchesRepository } from './matches.repository.js';
import type { LiveCricketFeedService } from './live-feed.service.js';
import type { PredictionsService } from '../predictions/predictions.service.js';
import type { LeaderboardService } from '../leaderboard/leaderboard.service.js';
import type { ChatService } from '../chat/chat.service.js';
import type { AskMatchService } from '../ai/ask.service.js';
import type { SimulatorService } from '../simulator/simulator.service.js';
import type { AuthService } from '../auth/auth.service.js';
import { asyncHandler, AppError } from '../../middleware/errors.js';
import {
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  requireRole,
} from '../../middleware/auth.js';

export interface MatchRouterDeps {
  db: DatabaseClient;
  authService: AuthService;
  matchesRepo: MatchesRepository;
  liveFeedService: LiveCricketFeedService;
  predictionsService: PredictionsService;
  leaderboardService: LeaderboardService;
  chatService: ChatService;
  askService: AskMatchService;
  simulatorService: SimulatorService;
}

function paramId(raw: string | string[] | undefined): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  return (val ?? '').trim();
}

export function createMatchesRouter(deps: MatchRouterDeps): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(deps.authService);
  const optionalAuth = createOptionalAuthMiddleware(deps.authService);

  // GET /api/matches (fetches real live matches automatically via CricketData API or official ESPNcricinfo RSS)
  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const realFeed = await deps.liveFeedService.fetchCurrentRealMatches();
      const realFeedConfigured = deps.liveFeedService.isConfigured() || realFeed.matches.length > 0;
      const showOnlyReal = deps.liveFeedService.shouldShowOnlyReal() && realFeed.matches.length > 0;

      if (showOnlyReal) {
        res.status(200).json({
          matches: realFeed.matches,
          realFeedConfigured,
          realFeedSource: realFeed.source,
          realFeedUpdatedAt: realFeed.pubDate,
          realFeedStale: realFeed.stale,
          realFeedCachedAt: realFeed.cachedAt,
          showOnlyReal: true,
          source: realFeed.source,
        });
        return;
      }

      const dbMatches = await deps.matchesRepo.listMatches();
      // Place REAL live/upcoming matches first so real cricket always headlines the app!
      const combined = [
        ...realFeed.matches.filter((m) => m.status === 'live'),
        ...realFeed.matches.filter((m) => m.status !== 'live'),
        ...dbMatches,
      ];
      res.status(200).json({
        matches: combined,
        realFeedConfigured,
        realFeedSource: realFeed.source,
        realFeedUpdatedAt: realFeed.pubDate,
        realFeedStale: realFeed.stale,
        realFeedCachedAt: realFeed.cachedAt,
        showOnlyReal: false,
        source: realFeed.matches.length > 0 ? realFeed.source : 'demo_simulation',
      });
    }),
  );

  // GET /api/matches/real/:cricApiId/squad — real player names for a live match
  router.get(
    '/real/:cricApiId/squad',
    asyncHandler(async (req, res) => {
      const cricApiId = paramId(req.params.cricApiId);
      if (!deps.liveFeedService.isConfigured()) {
        res.status(503).json({
          error: 'CRICKETDATA_API_KEY is not configured; cannot fetch live real-match squads.',
          code: 'LIVE_FEED_UNCONFIGURED',
          squads: [],
        });
        return;
      }
      const squads = await deps.liveFeedService.fetchRealSquad(cricApiId);
      res.status(200).json({ squads });
    }),
  );

  // GET /api/matches/real/:cricApiId/scorecard — full real batting/bowling scorecard
  router.get(
    '/real/:cricApiId/scorecard',
    asyncHandler(async (req, res) => {
      const cricApiId = paramId(req.params.cricApiId);
      if (!deps.liveFeedService.isConfigured()) {
        res.status(503).json({
          error: 'CRICKETDATA_API_KEY is not configured; add it to .env for full real scorecards.',
          code: 'LIVE_FEED_UNCONFIGURED',
          scorecard: null,
        });
        return;
      }
      const scorecard = await deps.liveFeedService.fetchRealScorecard(cricApiId);
      if (!scorecard) {
        res.status(404).json({ error: 'Scorecard not available yet', scorecard: null });
        return;
      }
      res.status(200).json({ scorecard });
    }),
  );

  // GET /api/matches/:id (full authoritative scoreboard)
  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const cycleParam = req.query.cycle ? Number(req.query.cycle) : undefined;
      const cycle =
        cycleParam !== undefined && Number.isInteger(cycleParam) && cycleParam >= 1
          ? cycleParam
          : undefined;
      const scoreboard = await deps.matchesRepo.getScoreboard(matchId, cycle);
      const simulator = await deps.simulatorService.getStatus(matchId);
      res.status(200).json({ scoreboard, simulator });
    }),
  );

  // GET /api/matches/:id/balls?since=<seq> (REQUIRED CONTRACT)
  router.get(
    '/:id/balls',
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const query = ballsQuerySchema.parse(req.query);
      const balls = await deps.matchesRepo.getBallsSince(matchId, query.since, {
        limit: query.limit,
        cycle: query.cycle,
      });
      res.status(200).json({ balls });
    }),
  );

  // GET /api/matches/:id/commentary
  router.get(
    '/:id/commentary',
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 40) || 40));
      const commentary = await deps.matchesRepo.getCommentaryForMatch(matchId, limit);
      res.status(200).json({ commentary });
    }),
  );

  // GET /api/matches/:id/summaries
  router.get(
    '/:id/summaries',
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const summaries = await deps.matchesRepo.getSummariesForMatch(matchId);
      res.status(200).json({ summaries });
    }),
  );

  // GET /api/matches/:id/predictions (current authenticated fan's predictions for this match)
  router.get(
    '/:id/predictions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const predictions = await deps.predictionsService.getUserPredictions(
        req.user!.id,
        paramId(req.params.id),
      );
      res.status(200).json({ predictions });
    }),
  );

  // POST /api/matches/:id/predictions (REQUIRED CONTRACT)
  router.post(
    '/:id/predictions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const parsed = createPredictionSchema.parse(req.body);
      const prediction = await deps.predictionsService.submitPrediction({
        userId: req.user!.id,
        matchId: paramId(req.params.id),
        innings: parsed.innings,
        over: parsed.over,
        bucket: parsed.bucket,
      });
      res.status(201).json({ prediction });
    }),
  );

  // GET /api/matches/:id/leaderboard (REQUIRED CONTRACT)
  router.get(
    '/:id/leaderboard',
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const match = await deps.matchesRepo.getMatchRow(matchId);
      if (!match) {
        throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
      }
      const query = leaderboardQuerySchema.parse(req.query);
      const result = await deps.leaderboardService.getLeaderboard(matchId, query);
      res.status(200).json({
        leaderboard: result.entries,
        entries: result.entries,
        total: result.total,
        page: result.page,
        limit: result.limit,
      });
    }),
  );

  // GET /api/matches/:id/chat
  router.get(
    '/:id/chat',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 60) || 60));
      const messages = await deps.chatService.listMessages(matchId, limit);
      res.status(200).json({ messages });
    }),
  );

  // POST /api/matches/:id/chat (REQUIRED CONTRACT)
  router.post(
    '/:id/chat',
    requireAuth,
    asyncHandler(async (req, res) => {
      const parsed = chatMessageSchema.parse(req.body);
      const message = await deps.chatService.postMessage({
        matchId: paramId(req.params.id),
        user: req.user!,
        rawText: parsed.text,
      });
      res.status(201).json({ message });
    }),
  );

  // POST /api/matches/:id/ask (REQUIRED CONTRACT)
  router.post(
    '/:id/ask',
    asyncHandler(async (req, res) => {
      const parsed = askQuestionSchema.parse(req.body);
      const response = await deps.askService.ask(paramId(req.params.id), parsed.question);
      res.status(200).json(response);
    }),
  );

  // POST /api/matches/:id/simulate (REQUIRED CONTRACT — ADMIN ONLY)
  router.post(
    '/:id/simulate',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const matchId = paramId(req.params.id);
      const body = simulateActionSchema.parse(req.body ?? {});

      await deps.db.query(
        `INSERT INTO public.audit_logs (actor_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'match', $3, $4::jsonb)`,
        [
          req.user!.id,
          `simulator_${body.action}`,
          matchId,
          JSON.stringify({ intervalMs: body.intervalMs ?? null }),
        ],
      );

      if (body.action === 'stop') {
        const result = await deps.simulatorService.stop(matchId);
        res.status(200).json({ status: 'stopped', ...result });
        return;
      }
      if (body.action === 'restart') {
        const result = await deps.simulatorService.restart(matchId, body.intervalMs);
        res.status(200).json(result);
        return;
      }
      if (body.action === 'step') {
        const ball = await deps.simulatorService.stepOnce(matchId);
        res.status(200).json({ status: 'stepped', ball });
        return;
      }
      const result = await deps.simulatorService.start(matchId, body.intervalMs);
      res.status(200).json(result);
    }),
  );

  return router;
}

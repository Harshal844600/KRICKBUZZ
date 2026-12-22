import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'node:http';
import type { AppConfig } from './config/env.js';
import type { DatabaseClient } from './db/client.js';
import { RedisBusService } from './redis/client.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createAuthRouter } from './modules/auth/auth.router.js';
import { MatchesRepository } from './modules/matches/matches.repository.js';
import { LiveCricketFeedService } from './modules/matches/live-feed.service.js';
import { createMatchesRouter } from './modules/matches/matches.router.js';
import { PredictionsService } from './modules/predictions/predictions.service.js';
import { LeaderboardService } from './modules/leaderboard/leaderboard.service.js';
import { LlmService } from './modules/ai/providers/llm-provider.js';
import { ModerationService } from './modules/moderation/moderation.service.js';
import { ChatService } from './modules/chat/chat.service.js';
import { CommentaryService } from './modules/ai/commentary.service.js';
import { AskMatchService } from './modules/ai/ask.service.js';
import { InningsSummaryService } from './modules/ai/summary.service.js';
import { SimulatorService } from './modules/simulator/simulator.service.js';
import { WebSocketHub } from './modules/websocket/ws-hub.js';
import { createUsersRouter } from './modules/users/users.router.js';
import { createAdminRouter } from './modules/admin/admin.router.js';

export interface BuiltApplication {
  app: Express;
  server: http.Server;
  wsHub: WebSocketHub;
  simulatorService: SimulatorService;
  commentaryService: CommentaryService;
  redis: RedisBusService;
  authService: AuthService;
  matchesRepo: MatchesRepository;
  predictionsService: PredictionsService;
  leaderboardService: LeaderboardService;
  chatService: ChatService;
  askService: AskMatchService;
  close(): Promise<void>;
}

export function buildApplication(
  config: AppConfig,
  db: DatabaseClient,
  redisOverride?: RedisBusService,
): BuiltApplication {
  const startedAtMs = Date.now();
  const app = express();
  const server = http.createServer(app);

  // Core services
  const redis = redisOverride ?? new RedisBusService(config);
  const authService = new AuthService(db, config);
  const matchesRepo = new MatchesRepository(db);
  const liveFeedService = new LiveCricketFeedService(config);
  const predictionsService = new PredictionsService(db);
  const leaderboardService = new LeaderboardService(db);
  const llm = new LlmService(config);
  const moderationService = new ModerationService(llm);
  const chatService = new ChatService(db, redis, moderationService);
  const commentaryService = new CommentaryService(db, redis, llm);
  const askService = new AskMatchService(matchesRepo, llm);
  const summaryService = new InningsSummaryService(db, redis, llm);
  const simulatorService = new SimulatorService(
    db,
    redis,
    config,
    matchesRepo,
    predictionsService,
    leaderboardService,
    commentaryService,
    summaryService,
  );
  const wsHub = new WebSocketHub(server, config, matchesRepo, redis);

  // Security & middleware
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) {
          cb(null, true);
          return;
        }
        if (
          !config.isProd ||
          config.corsOrigins.includes('*') ||
          config.corsOrigins.includes(origin)
        ) {
          cb(null, true);
          return;
        }
        cb(new Error('Origin not permitted by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    }),
  );
  app.use(requestIdMiddleware);
  app.use(express.json({ limit: '100kb' }));

  // Lightweight global API rate limit (180 req / min per IP)
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/health/')) {
      next();
      return;
    }
    const ip = req.ip || 'unknown';
    const rl = await redis.checkRateLimit(`krikbuzz:rl:api:${ip}`, 180, 60_000);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      res.status(429).json({
        error: 'Too many requests. Please slow down.',
        code: 'GLOBAL_RATE_LIMITED',
      });
      return;
    }
    next();
  });

  // Required health contract + liveness/readiness probes
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/health/live', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
    });
  });

  app.get('/api/health/ready', async (_req, res) => {
    const dbOk = await db.ping();
    const redisRequired = config.isProd && Boolean(config.redisUrl);
    const redisOk = !config.redisUrl ? false : await redis.ping();
    const ready = dbOk && (!redisRequired || redisOk);
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      dependencies: {
        database: { ok: dbOk, mode: db.mode },
        redis: { ok: redisOk, mode: redis.busMode },
        auth: { mode: authService.mode },
        ai: { provider: llm.configuredLabel },
      },
    });
  });

  // Feature routers
  app.use('/api/auth', createAuthRouter(authService, db));
  app.use(
    '/api/matches',
    createMatchesRouter({
      db,
      authService,
      matchesRepo,
      liveFeedService,
      predictionsService,
      leaderboardService,
      chatService,
      askService,
      simulatorService,
    }),
  );
  app.use('/api/users', createUsersRouter(authService, predictionsService, leaderboardService));
  app.use(
    '/api/admin',
    createAdminRouter({
      db,
      redis,
      authService,
      simulatorService,
      wsHub,
      llm,
      startedAtMs,
    }),
  );

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return {
    app,
    server,
    wsHub,
    simulatorService,
    commentaryService,
    redis,
    authService,
    matchesRepo,
    predictionsService,
    leaderboardService,
    chatService,
    askService,
    async close() {
      commentaryService.shutdown();
      await simulatorService.shutdown();
      await wsHub.close();
      if (!redisOverride) {
        await redis.close();
      }
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

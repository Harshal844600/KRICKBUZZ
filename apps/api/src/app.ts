import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'node:http';
import type { AppConfig } from './config/env.js';
import type { DatabaseClient } from './db/client.js';
import { RedisBusService } from './redis/client.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createCsrfOriginCheck } from './middleware/auth.js';
import { configureSentry, isSentryConfigured, metrics } from './config/metrics.js';
import crypto from 'node:crypto';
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
  configureSentry(config.sentryDsn);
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
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: config.isProd ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    next();
  });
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

  // Prometheus HTTP duration & status metrics
  app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();
    res.on('finish', () => {
      if (req.path === '/metrics') return;
      const elapsedSec = Number(process.hrtime.bigint() - startNs) / 1e9;
      const rawRoute = `${req.baseUrl || ''}${req.route?.path || req.path}`
        .replace(/\/matches\/[^/]+/g, '/matches/:id')
        .replace(/\/real\/[^/]+/g, '/real/:cricApiId');
      metrics.httpRequestsTotal.inc({
        method: req.method,
        route: rawRoute || '/',
        status_code: String(res.statusCode),
      });
      metrics.httpDurationSeconds.observe(elapsedSec, {
        method: req.method,
        route: rawRoute || '/',
      });
    });
    next();
  });

  app.use(express.json({ limit: '100kb' }));
  app.use('/api', createCsrfOriginCheck(config));

  // Lightweight global API rate limit (180 req / min per IP)
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/health/')) {
      next();
      return;
    }
    const ip = req.ip || 'unknown';
    const rl = await redis.checkRateLimit(`krikbuzz:rl:api:${ip}`, 180, 60_000);
    if (!rl.allowed) {
      metrics.rateLimitHitsTotal.inc({ scope: 'api' });
      res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      res.status(429).json({
        error: 'Too many requests. Please slow down.',
        code: 'GLOBAL_RATE_LIMITED',
      });
      return;
    }
    next();
  });

  // Strict brute-force guard on auth endpoints (25 req / min per IP in prod, 120 in test/dev)
  app.use('/api/auth', async (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const limit = config.isProd ? 25 : 120;
    const ip = req.ip || 'unknown';
    const rl = await redis.checkRateLimit(`krikbuzz:rl:auth:${ip}`, limit, 60_000);
    if (!rl.allowed) {
      metrics.rateLimitHitsTotal.inc({ scope: 'auth' });
      res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      res.status(429).json({
        error: 'Too many authentication attempts. Please wait a minute.',
        code: 'AUTH_RATE_LIMITED',
      });
      return;
    }
    next();
  });

  // Quota guard on Ask AI endpoint (20 req / min per IP in prod, 60 in test/dev)
  app.use('/api/matches/:id/ask', async (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const limit = config.isProd ? 20 : 60;
    const ip = req.ip || 'unknown';
    const rl = await redis.checkRateLimit(`krikbuzz:rl:ask:${ip}`, limit, 60_000);
    if (!rl.allowed) {
      metrics.rateLimitHitsTotal.inc({ scope: 'ask' });
      res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      res.status(429).json({
        error: 'Too many AI questions. Please wait a moment.',
        code: 'ASK_RATE_LIMITED',
      });
      return;
    }
    next();
  });

  // Prometheus scrape endpoint (protected with timing-safe METRICS_TOKEN if configured)
  app.get('/metrics', (req, res) => {
    if (config.metricsToken) {
      const provided = (req.header('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
      const expectedBuf = Buffer.from(config.metricsToken);
      const providedBuf = Buffer.from(provided);
      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(401).json({ error: 'Unauthorized metrics scrape', code: 'UNAUTHORIZED' });
        return;
      }
    } else if (config.isProd) {
      res.status(403).json({
        error: 'Configure METRICS_TOKEN to expose /metrics in production.',
        code: 'METRICS_DISABLED',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(
      metrics.renderPrometheus({
        uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
        wsActiveConnections: wsHub.getStats().connectedClients,
        commentaryQueueDepth: commentaryService.getQueueDepth(),
        redisConnected: redis.isRedisConnected(),
      }),
    );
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
        ai: {
          provider: llm.configuredLabel,
          providers: llm.getProviderHealth(),
          commentaryQueueDepth: commentaryService.getQueueDepth(),
        },
        observability: {
          metricsEnabled: Boolean(config.metricsToken) || !config.isProd,
          sentryEnabled: isSentryConfigured(),
        },
      },
    });
  });

  // Feature routers
  app.use('/api/auth', createAuthRouter(authService, db, config));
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

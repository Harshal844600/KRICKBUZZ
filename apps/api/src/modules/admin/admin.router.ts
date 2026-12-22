import { Router } from 'express';
import type { AdminTelemetry } from '@krikbuzz/shared';
import type { DatabaseClient } from '../../db/client.js';
import type { RedisBusService } from '../../redis/client.js';
import type { AuthService } from '../auth/auth.service.js';
import type { SimulatorService } from '../simulator/simulator.service.js';
import type { WebSocketHub } from '../websocket/ws-hub.js';
import type { LlmService } from '../ai/providers/llm-provider.js';
import { createAuthMiddleware, requireRole } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errors.js';
import { logger } from '../../config/logger.js';

export interface AdminRouterDeps {
  db: DatabaseClient;
  redis: RedisBusService;
  authService: AuthService;
  simulatorService: SimulatorService;
  wsHub: WebSocketHub;
  llm: LlmService;
  startedAtMs: number;
}

export function createAdminRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(deps.authService);
  const requireAdmin = requireRole('admin');

  router.use(requireAuth, requireAdmin);

  router.get(
    '/telemetry',
    asyncHandler(async (_req, res) => {
      const [sim, dbHealthy, counts, chatCounts, aiCounts] = await Promise.all([
        deps.simulatorService.getStatus('demo'),
        deps.db.ping(),
        deps.db.query<{
          fans: string;
          balls: string;
          preds: string;
          pending_preds: string;
        }>(`
          SELECT
            (SELECT COUNT(*) FROM public.profiles)::text AS fans,
            (SELECT COUNT(*) FROM public.balls)::text AS balls,
            (SELECT COUNT(*) FROM public.predictions)::text AS preds,
            (SELECT COUNT(*) FROM public.predictions WHERE status = 'pending')::text AS pending_preds
        `),
        deps.db.query<{ approved: string; rejected: string }>(`
          SELECT
            COALESCE(SUM(CASE WHEN moderation_status = 'approved' THEN 1 ELSE 0 END), 0)::text AS approved,
            COALESCE(SUM(CASE WHEN moderation_status = 'rejected' THEN 1 ELSE 0 END), 0)::text AS rejected
          FROM public.chat_messages
        `),
        deps.db.query<{ generated: string; pending: string; unavailable: string }>(`
          SELECT
            COALESCE(SUM(CASE WHEN generation_status = 'generated' THEN 1 ELSE 0 END), 0)::text AS generated,
            COALESCE(SUM(CASE WHEN generation_status = 'pending' THEN 1 ELSE 0 END), 0)::text AS pending,
            COALESCE(SUM(CASE WHEN generation_status = 'unavailable' THEN 1 ELSE 0 END), 0)::text AS unavailable
          FROM public.ai_commentary
        `),
      ]);

      const wsStats = deps.wsHub.getStats();
      const c = counts.rows[0]!;
      const ch = chatCounts.rows[0]!;
      const ai = aiCounts.rows[0]!;

      const telemetry: AdminTelemetry = {
        simulator: sim,
        realtime: {
          connectedClients: wsStats.connectedClients,
          clientsByMatch: wsStats.clientsByMatch,
          busMode: deps.redis.busMode,
          redisConnected: deps.redis.isRedisConnected(),
        },
        database: {
          mode: deps.db.mode,
          healthy: dbHealthy,
          totalFans: Number(c.fans),
          totalBalls: Number(c.balls),
          totalPredictions: Number(c.preds),
          pendingPredictions: Number(c.pending_preds),
        },
        moderation: {
          approvedChat: Number(ch.approved),
          rejectedChat: Number(ch.rejected),
        },
        ai: {
          configuredProvider: deps.llm.configuredLabel,
          commentaryGenerated: Number(ai.generated),
          commentaryPending: Number(ai.pending),
          commentaryUnavailable: Number(ai.unavailable),
        },
        recentErrors: logger.getRecentErrors().slice(0, 15),
        uptimeSeconds: Math.floor((Date.now() - deps.startedAtMs) / 1000),
      };

      res.status(200).json(telemetry);
    }),
  );

  router.get(
    '/audit-logs',
    asyncHandler(async (_req, res) => {
      const logs = await deps.db.query(
        `SELECT a.id, a.action, a.resource_type, a.resource_id, a.metadata, a.created_at,
                p.name AS actor_name, p.email AS actor_email
         FROM public.audit_logs a
         LEFT JOIN public.profiles p ON p.id = a.actor_id
         ORDER BY a.created_at DESC
         LIMIT 50`,
      );
      res.status(200).json({ logs: logs.rows });
    }),
  );

  return router;
}

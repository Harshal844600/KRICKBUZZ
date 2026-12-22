import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import type { BallEvent, ServerWsEvent } from '@krikbuzz/shared';
import type { AppConfig } from '../../config/env.js';
import type { MatchesRepository } from '../matches/matches.repository.js';
import type { RedisBusService } from '../../redis/client.js';
import { logger } from '../../config/logger.js';
import { metrics } from '../../config/metrics.js';

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  ip: string;
  state: 'replaying' | 'live';
  buffer: ServerWsEvent[];
  lastSentSeq: number;
  isAlive: boolean;
  backfilling: boolean;
  unsubscribe?: () => Promise<void>;
}

const MAX_BUFFERED_EVENTS = 500;
const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB backpressure guard
const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * Real-time WebSocket Hub implementing:
 * - Coordinated, race-free replay-to-live handoff via confirmed Redis subscription + DB watermark
 * - Strict sequence deduplication & ascending order guarantee
 * - Automatic server-side gap backfill if a pub/sub blip drops a sequence
 * - Backpressure guard & heartbeat stale-socket cleanup
 */
export class WebSocketHub {
  private wss: WebSocketServer;
  private sessionsByMatch = new Map<string, Set<ClientSession>>();
  private connectionsByIp = new Map<string, number>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private totalClients = 0;

  constructor(
    httpServer: HttpServer,
    private readonly config: AppConfig,
    private readonly matchesRepo: MatchesRepository,
    private readonly redis: RedisBusService,
  ) {
    this.wss = new WebSocketServer({
      server: httpServer,
      path: '/ws',
      maxPayload: 16 * 1024,
      verifyClient: ({ origin }, cb) => {
        if (!origin) {
          // Allow non-browser evaluation/CLI/load clients without Origin header
          cb(true);
          return;
        }
        const allowed =
          !this.config.isProd ||
          this.config.corsOrigins.includes('*') ||
          this.config.corsOrigins.includes(origin);
        cb(allowed, allowed ? undefined : 403, allowed ? undefined : 'Origin not allowed');
      },
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const set of this.sessionsByMatch.values()) {
        for (const session of set) {
          if (!session.isAlive) {
            session.ws.terminate();
            continue;
          }
          session.isAlive = false;
          try {
            session.ws.ping();
          } catch {
            session.ws.terminate();
          }
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  getStats(): { connectedClients: number; clientsByMatch: Record<string, number> } {
    const clientsByMatch: Record<string, number> = {};
    for (const [matchId, set] of this.sessionsByMatch.entries()) {
      clientsByMatch[matchId] = set.size;
    }
    return {
      connectedClients: this.totalClients,
      clientsByMatch,
    };
  }

  private sendJson(session: ClientSession, payload: ServerWsEvent): void {
    if (session.ws.readyState !== WebSocket.OPEN) return;
    if (session.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      logger.warn('Terminating slow WebSocket client exceeding backpressure threshold', {
        scope: 'ws',
        matchId: session.matchId,
      });
      session.ws.terminate();
      return;
    }
    session.ws.send(JSON.stringify(payload));
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const baseUrl = `http://${req.headers.host ?? 'localhost'}`;
    const parsedUrl = new URL(req.url ?? '/ws', baseUrl);
    const matchId = (parsedUrl.searchParams.get('matchId') ?? 'demo').trim();
    const rawSince = parsedUrl.searchParams.get('since');
    const parsedSince = rawSince !== null ? Number.parseInt(rawSince, 10) : null;
    const sinceSeq =
      parsedSince !== null && Number.isFinite(parsedSince) && parsedSince >= 0
        ? parsedSince
        : null;

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(matchId)) {
      metrics.wsConnectionsRejectedTotal.inc({ reason: 'invalid_match_id' });
      ws.close(1008, 'Invalid matchId');
      return;
    }

    const fwd = req.headers['x-forwarded-for'];
    const ip =
      (typeof fwd === 'string' ? fwd.split(',')[0]?.trim() : undefined) ||
      req.socket.remoteAddress ||
      'unknown';
    const currentIpCount = this.connectionsByIp.get(ip) ?? 0;
    if (currentIpCount >= this.config.wsMaxConnectionsPerIp) {
      metrics.wsConnectionsRejectedTotal.inc({ reason: 'ip_cap' });
      ws.close(1013, 'Too many concurrent connections from this IP');
      return;
    }
    this.connectionsByIp.set(ip, currentIpCount + 1);
    metrics.wsConnectionsTotal.inc();

    const session: ClientSession = {
      ws,
      matchId,
      ip,
      state: 'replaying',
      buffer: [],
      lastSentSeq: sinceSeq ?? 0,
      isAlive: true,
      backfilling: false,
    };

    let set = this.sessionsByMatch.get(matchId);
    if (!set) {
      set = new Set();
      this.sessionsByMatch.set(matchId, set);
    }
    set.add(session);
    this.totalClients += 1;

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', (data) => {
      this.handleClientMessage(session, data);
    });

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      const group = this.sessionsByMatch.get(matchId);
      if (group && group.delete(session)) {
        this.totalClients = Math.max(0, this.totalClients - 1);
        if (group.size === 0) {
          this.sessionsByMatch.delete(matchId);
        }
      }
      const nextIpCount = (this.connectionsByIp.get(ip) ?? 1) - 1;
      if (nextIpCount <= 0) {
        this.connectionsByIp.delete(ip);
      } else {
        this.connectionsByIp.set(ip, nextIpCount);
      }
      if (session.unsubscribe) {
        void session.unsubscribe();
        session.unsubscribe = undefined;
      }
    };

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      logger.debug('WebSocket client error', {
        scope: 'ws',
        matchId,
        error: err.message,
      });
    });

    try {
      // STEP 1: Verify match exists
      const match = await this.matchesRepo.getMatchRow(matchId);
      if (!match) {
        this.sendJson(session, {
          type: 'system',
          matchId,
          event: 'error',
          message: `Match '${matchId}' not found`,
          timestamp: new Date().toISOString(),
        });
        ws.close(1008, 'Match not found');
        cleanup();
        return;
      }

      // STEP 2: Establish & CONFIRM Redis subscription BEFORE reading DB watermark
      const unsub = await this.redis.subscribeMatch(matchId, (event) => {
        this.onPubSubEvent(session, event);
      });
      session.unsubscribe = unsub;

      if (ws.readyState !== WebSocket.OPEN) {
        cleanup();
        return;
      }

      // STEP 3: Capture DB sequence watermark
      const watermarkSeq = await this.matchesRepo.getWatermarkSeq(matchId);

      // STEP 4: Send historical replay if client supplied ?since=<seq> (otherwise send current watermark)
      if (sinceSeq !== null) {
        const missed = await this.matchesRepo.getBallsSince(matchId, sinceSeq, {
          maxSeq: watermarkSeq,
        });
        for (const ball of missed) {
          if (ball.seq > session.lastSentSeq) {
            this.sendJson(session, ball);
            session.lastSentSeq = ball.seq;
          }
        }
        this.sendJson(session, {
          type: 'system',
          matchId,
          event: 'replay_complete',
          message: `Replayed ${missed.length} delivery event(s)`,
          lastSeq: session.lastSentSeq,
          cycle: Number(match.current_cycle),
          timestamp: new Date().toISOString(),
        });
      } else {
        session.lastSentSeq = watermarkSeq;
        this.sendJson(session, {
          type: 'system',
          matchId,
          event: 'connected',
          message: 'Connected to live match stream',
          lastSeq: watermarkSeq,
          cycle: Number(match.current_cycle),
          timestamp: new Date().toISOString(),
        });
      }

      // STEP 5: Drain buffered live events strictly above watermark & deduplicate by seq
      const buffered = session.buffer.splice(0, session.buffer.length);
      const ballEvents = buffered
        .filter((e): e is BallEvent => e.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      const nonBallEvents = buffered.filter((e) => e.type !== 'ball');

      for (const ball of ballEvents) {
        if (ball.seq > watermarkSeq && ball.seq > session.lastSentSeq) {
          this.sendJson(session, ball);
          session.lastSentSeq = ball.seq;
        }
      }
      for (const ev of nonBallEvents) {
        this.sendJson(session, ev);
      }

      // STEP 6: Transition cleanly to live delivery
      session.state = 'live';
      logger.debug('WebSocket client entered live mode', {
        scope: 'ws',
        matchId,
        sinceSeq,
        watermarkSeq,
        lastSentSeq: session.lastSentSeq,
      });
    } catch (err) {
      logger.error('Failed to initialize WebSocket session', {
        scope: 'ws',
        matchId,
        error: err,
      });
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Internal stream error');
      }
      cleanup();
    }
  }

  private onPubSubEvent(session: ClientSession, event: ServerWsEvent): void {
    if (session.ws.readyState !== WebSocket.OPEN) return;

    if (session.state === 'replaying' || session.backfilling) {
      if (session.buffer.length >= MAX_BUFFERED_EVENTS) {
        session.ws.close(1013, 'Buffer overflow; please reconnect with latest seq');
        return;
      }
      session.buffer.push(event);
      return;
    }

    if (event.type === 'ball') {
      // Drop duplicates or stale out-of-order deliveries
      if (event.seq <= session.lastSentSeq) {
        return;
      }
      // Gap detected! Backfill missing deliveries from DB before forwarding this ball
      if (session.lastSentSeq > 0 && event.seq > session.lastSentSeq + 1) {
        void this.backfillGapAndResume(session, event);
        return;
      }
      this.sendJson(session, event);
      session.lastSentSeq = event.seq;
      return;
    }

    this.sendJson(session, event);
  }

  private async backfillGapAndResume(
    session: ClientSession,
    triggerBall: BallEvent,
  ): Promise<void> {
    session.backfilling = true;
    session.buffer.push(triggerBall);
    try {
      const missing = await this.matchesRepo.getBallsSince(session.matchId, session.lastSentSeq, {
        maxSeq: triggerBall.seq,
      });
      for (const b of missing) {
        if (b.seq > session.lastSentSeq) {
          this.sendJson(session, b);
          session.lastSentSeq = b.seq;
        }
      }
      const queued = session.buffer.splice(0, session.buffer.length);
      const balls = queued
        .filter((e): e is BallEvent => e.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      for (const b of balls) {
        if (b.seq > session.lastSentSeq) {
          this.sendJson(session, b);
          session.lastSentSeq = b.seq;
        }
      }
      for (const e of queued.filter((ev) => ev.type !== 'ball')) {
        this.sendJson(session, e);
      }
    } catch (err) {
      logger.error('Gap backfill failed on WebSocket session', {
        scope: 'ws',
        matchId: session.matchId,
        error: err,
      });
    } finally {
      session.backfilling = false;
    }
  }

  private handleClientMessage(session: ClientSession, raw: RawData): void {
    try {
      const text = raw.toString('utf-8');
      if (text.length > 1024) return;
      const msg = JSON.parse(text) as { type?: string };
      if (msg.type === 'ping') {
        session.isAlive = true;
        this.sendJson(session, {
          type: 'system',
          matchId: session.matchId,
          event: 'pong',
          message: 'pong',
          lastSeq: session.lastSentSeq,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      // Ignore malformed client frames cleanly
    }
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const set of this.sessionsByMatch.values()) {
      for (const session of set) {
        session.ws.close(1001, 'Server shutting down');
      }
    }
    this.sessionsByMatch.clear();
    this.totalClients = 0;
    await new Promise<void>((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}

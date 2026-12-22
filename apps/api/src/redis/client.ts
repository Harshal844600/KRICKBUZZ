import { Redis as IORedis } from 'ioredis';
import { Redis as UpstashRedis } from '@upstash/redis';
import type { ServerWsEvent } from '@krikbuzz/shared';
import type { AppConfig } from '../config/env.js';
import { logger } from '../config/logger.js';

export type MatchEventHandler = (event: ServerWsEvent) => void;

const RENEW_LEASE_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("PEXPIRE", KEYS[1], ARGV[2])
  else
    return 0
  end
`;

const RELEASE_LEASE_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  else
    return 0
  end
`;

const SLIDING_RATE_LIMIT_LUA = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])
  local member = ARGV[4]

  redis.call("ZREMRANGEBYSCORE", key, 0, now - window)
  local current = redis.call("ZCARD", key)
  if current >= limit then
    local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
    local retryAfter = window
    if #oldest >= 2 then
      retryAfter = math.max(1, window - (now - tonumber(oldest[2])))
    end
    return {0, current, retryAfter}
  end
  redis.call("ZADD", key, now, member)
  redis.call("PEXPIRE", key, window + 1000)
  return {1, current + 1, 0}
`;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterMs: number;
}

/**
 * Unified Redis / Pub-Sub / Distributed Lock / Rate-Limit service.
 * - Prefers TCP REDIS_URL (full Pub/Sub + Lua atomic leases + rate limiting)
 * - Supports UPSTASH_REDIS_REST_URL/TOKEN for REST caching, counters, locks
 * - Explicitly reports mode 'redis' vs 'local-dev' so health/readiness stays transparent
 */
export class RedisBusService {
  readonly busMode: 'redis' | 'local-dev';
  private pub: IORedis | null = null;
  private sub: IORedis | null = null;
  private upstash: UpstashRedis | null = null;
  private localHandlers = new Map<string, Set<MatchEventHandler>>();
  private localRateLimits = new Map<string, number[]>();
  private localLocks = new Map<string, { owner: string; expiresAt: number }>();
  private localCounters = new Map<string, number>();
  private subReadyPromise: Promise<void> | null = null;
  private subscribedChannels = new Set<string>();
  private redisHealthy = false;

  constructor(config: AppConfig) {
    if (config.redisUrl) {
      this.busMode = 'redis';
      const opts = {
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        enableReadyCheck: true,
      };
      this.pub = new IORedis(config.redisUrl, opts);
      this.sub = new IORedis(config.redisUrl, opts);

      this.pub.on('ready', () => {
        this.redisHealthy = true;
      });
      this.pub.on('error', (err) => {
        this.redisHealthy = false;
        logger.error('Redis publisher error', { scope: 'redis', error: err });
      });
      this.sub.on('error', (err) => {
        logger.error('Redis subscriber error', { scope: 'redis', error: err });
      });

      this.sub.on('message', (channel, payload) => {
        try {
          const event = JSON.parse(payload) as ServerWsEvent;
          const handlers = this.localHandlers.get(channel);
          if (handlers) {
            for (const fn of handlers) {
              fn(event);
            }
          }
        } catch (err) {
          logger.error('Failed to parse Redis pub/sub payload', {
            scope: 'redis',
            channel,
            error: err,
          });
        }
      });
    } else {
      this.busMode = 'local-dev';
      if (config.upstashRestUrl && config.upstashRestToken) {
        this.upstash = new UpstashRedis({
          url: config.upstashRestUrl,
          token: config.upstashRestToken,
        });
      }
    }
  }

  async connect(): Promise<void> {
    if (this.pub && this.sub) {
      this.subReadyPromise = (async () => {
        await Promise.all([this.pub!.connect(), this.sub!.connect()]);
        this.redisHealthy = true;
        logger.info('Connected to Redis TCP pub/sub', { scope: 'redis' });
      })();
      try {
        await this.subReadyPromise;
      } catch (err) {
        this.redisHealthy = false;
        logger.error('Redis connect failed; continuing in degraded mode', {
          scope: 'redis',
          error: err,
        });
      }
    } else if (this.upstash) {
      try {
        await this.upstash.ping();
        this.redisHealthy = true;
        logger.info('Connected to Upstash Redis REST', { scope: 'redis' });
      } catch (err) {
        this.redisHealthy = false;
        logger.error('Upstash Redis REST ping failed', { scope: 'redis', error: err });
      }
    }
  }

  isRedisConnected(): boolean {
    return this.redisHealthy;
  }

  private channelForMatch(matchId: string): string {
    return `krikbuzz:match:${matchId}`;
  }

  /**
   * Ensures subscription is ACTIVE before returning (critical for replay-to-live handoff).
   */
  async subscribeMatch(matchId: string, handler: MatchEventHandler): Promise<() => Promise<void>> {
    const channel = this.channelForMatch(matchId);
    let set = this.localHandlers.get(channel);
    if (!set) {
      set = new Set();
      this.localHandlers.set(channel, set);
    }
    set.add(handler);

    if (this.sub && this.redisHealthy && !this.subscribedChannels.has(channel)) {
      await this.sub.subscribe(channel);
      this.subscribedChannels.add(channel);
    }

    return async () => {
      const current = this.localHandlers.get(channel);
      if (current) {
        current.delete(handler);
        if (current.size === 0) {
          this.localHandlers.delete(channel);
          if (this.sub && this.subscribedChannels.has(channel)) {
            this.subscribedChannels.delete(channel);
            try {
              await this.sub.unsubscribe(channel);
            } catch {
              // ignore shutdown unsubscribe errors
            }
          }
        }
      }
    };
  }

  async publishMatchEvent(matchId: string, event: ServerWsEvent): Promise<void> {
    const channel = this.channelForMatch(matchId);
    if (this.pub && this.redisHealthy) {
      await this.pub.publish(channel, JSON.stringify(event));
      return;
    }
    // Single-process local event delivery (only when Redis TCP pub/sub unavailable)
    const handlers = this.localHandlers.get(channel);
    if (handlers) {
      for (const fn of handlers) {
        fn(event);
      }
    }
  }

  async acquireLease(key: string, ownerId: string, ttlMs: number): Promise<boolean> {
    if (this.pub && this.redisHealthy) {
      const res = await this.pub.set(key, ownerId, 'PX', ttlMs, 'NX');
      return res === 'OK';
    }
    if (this.upstash && this.redisHealthy) {
      const res = await this.upstash.set(key, ownerId, { nx: true, px: ttlMs });
      return res === 'OK';
    }
    const now = Date.now();
    const existing = this.localLocks.get(key);
    if (!existing || existing.expiresAt <= now || existing.owner === ownerId) {
      this.localLocks.set(key, { owner: ownerId, expiresAt: now + ttlMs });
      return true;
    }
    return false;
  }

  async renewLease(key: string, ownerId: string, ttlMs: number): Promise<boolean> {
    if (this.pub && this.redisHealthy) {
      const res = await this.pub.eval(RENEW_LEASE_LUA, 1, key, ownerId, String(ttlMs));
      return Number(res) === 1;
    }
    if (this.upstash && this.redisHealthy) {
      const current = await this.upstash.get<string>(key);
      if (current === ownerId) {
        await this.upstash.pexpire(key, ttlMs);
        return true;
      }
      return false;
    }
    const now = Date.now();
    const existing = this.localLocks.get(key);
    if (existing && existing.owner === ownerId && existing.expiresAt > now) {
      existing.expiresAt = now + ttlMs;
      return true;
    }
    return false;
  }

  async releaseLease(key: string, ownerId: string): Promise<void> {
    if (this.pub && this.redisHealthy) {
      await this.pub.eval(RELEASE_LEASE_LUA, 1, key, ownerId);
      return;
    }
    if (this.upstash && this.redisHealthy) {
      const current = await this.upstash.get<string>(key);
      if (current === ownerId) {
        await this.upstash.del(key);
      }
      return;
    }
    const existing = this.localLocks.get(key);
    if (existing && existing.owner === ownerId) {
      this.localLocks.delete(key);
    }
  }

  async checkRateLimit(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;

    if (this.pub && this.redisHealthy) {
      const res = (await this.pub.eval(
        SLIDING_RATE_LIMIT_LUA,
        1,
        key,
        String(now),
        String(windowMs),
        String(limit),
        member,
      )) as [number, number, number];
      return {
        allowed: Number(res[0]) === 1,
        count: Number(res[1]),
        retryAfterMs: Number(res[2]),
      };
    }

    // Sliding window fallback for Upstash REST or single-instance dev/test
    const bucketKey = this.upstash && this.redisHealthy
      ? `rl:${key}:${Math.floor(now / windowMs)}`
      : null;

    if (bucketKey && this.upstash) {
      const count = await this.upstash.incr(bucketKey);
      if (count === 1) {
        await this.upstash.pexpire(bucketKey, windowMs);
      }
      return {
        allowed: count <= limit,
        count,
        retryAfterMs: count <= limit ? 0 : windowMs - (now % windowMs),
      };
    }

    const timestamps = (this.localRateLimits.get(key) ?? []).filter(
      (t) => now - t < windowMs,
    );
    if (timestamps.length >= limit) {
      const oldest = timestamps[0]!;
      this.localRateLimits.set(key, timestamps);
      return {
        allowed: false,
        count: timestamps.length,
        retryAfterMs: Math.max(1, windowMs - (now - oldest)),
      };
    }
    timestamps.push(now);
    this.localRateLimits.set(key, timestamps);
    return { allowed: true, count: timestamps.length, retryAfterMs: 0 };
  }

  async incrCounter(key: string): Promise<number> {
    if (this.pub && this.redisHealthy) return this.pub.incr(key);
    if (this.upstash && this.redisHealthy) return this.upstash.incr(key);
    const next = (this.localCounters.get(key) ?? 0) + 1;
    this.localCounters.set(key, next);
    return next;
  }

  async ping(): Promise<boolean> {
    if (this.pub) {
      try {
        const res = await this.pub.ping();
        this.redisHealthy = res === 'PONG';
        return this.redisHealthy;
      } catch {
        this.redisHealthy = false;
        return false;
      }
    }
    if (this.upstash) {
      try {
        await this.upstash.ping();
        this.redisHealthy = true;
        return true;
      } catch {
        this.redisHealthy = false;
        return false;
      }
    }
    return false;
  }

  async close(): Promise<void> {
    this.localHandlers.clear();
    if (this.sub) {
      try {
        await this.sub.quit();
      } catch {
        this.sub.disconnect();
      }
    }
    if (this.pub) {
      try {
        await this.pub.quit();
      } catch {
        this.pub.disconnect();
      }
    }
  }
}

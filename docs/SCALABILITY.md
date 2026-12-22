# Scalability Strategy — Targeting 100,000 Concurrent Fans

> **Honesty Note**: This repository has been verified locally with a 50-client concurrent WebSocket load test (see final report). It has **not** been load-tested to 100,000 concurrent fans yet.

## How This Architecture Scales Horizontally

1. **Decoupled WebSocket Tier**: Express + `ws` nodes are stateless regarding match events. Every delivery is published once via Redis Pub/Sub (`krikbuzz:match:<id>`) and fanned out locally in memory to connected sockets — **zero DB query per WebSocket client on every live ball**.
2. **Single-Leader Simulator**: Redis atomic leases (`SET NX PX 15000` + Lua renew/release) plus PostgreSQL lease columns guarantee only one replica advances the match clock regardless of replica count.
3. **Database Protection**:
   - Transaction-pooled Supabase connections (`DATABASE_URL` port `6543`) keep connection counts bounded.
   - Read-heavy REST endpoints (`GET /api/matches`, `/balls`, `/leaderboard`) can route to PostgreSQL read replicas and short-TTL Redis caches.
   - Async commentary & innings summaries run off the critical broadcast path.
4. **Backpressure & Protection**: Slow sockets exceeding `1 MB` `bufferedAmount` are terminated to prevent heap bloat; heartbeats prune dead TCP connections every 25s; distributed Redis Lua rate limits prevent chat/API abuse.

## First Bottleneck at High Scale (100k Fans)

1. **Single-node WebSocket fanout & OS FD / NIC egress**: One Node.js instance comfortably serves ~5k–15k active WS connections depending on event payload size and CPU. At 100k fans:
   - Run ~10–20 horizontally autoscaled WS gateway pods behind an L4/L7 load balancer (with WebSocket upgrade support).
   - Shard fanout with **Redis Cluster / Redis Streams** or **NATS JetStream** if pub/sub broadcast volume spikes across pods.
   - Slim the `scoreboard` broadcast event (send delta/compact payloads instead of full batter/bowler history on every delivery).
2. **Reconnection Thundering Herd**: When a pod restarts, thousands of clients reconnect simultaneously with `?since=<seq>`. Jittered exponential backoff (already implemented in `useMatchSocket.ts`) plus **Redis-cached rolling tail window** (last 500 balls per match) avoids hammering PostgreSQL during reconnect storms.
3. **Leaderboard Aggregation**: Replace live `GROUP BY` over `predictions` with a **Redis Sorted Set (`ZADD`/`ZREVRANGE`)** updated transactionally when an over finishes, backed by PostgreSQL as the system of record.

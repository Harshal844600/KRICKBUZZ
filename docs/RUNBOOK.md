# KRIKBUZZ LIVE — Production Operations Runbook

This runbook documents incident response, backups, recovery, secret rotation, and SLO alerting for **KRIKBUZZ LIVE**.

## 1. Service Health & Telemetry Endpoints

| Endpoint | Purpose | Healthy Code |
|---|---|---|
| `GET /api/health` | Basic uptime contract (`{ "status": "ok" }`) | `200` |
| `GET /api/health/live` | Liveness probe (process alive) | `200` |
| `GET /api/health/ready` | Readiness probe (DB + Redis + AI + queue depth) | `200` (`503` if degraded) |
| `GET /metrics` | Prometheus text exposition (`0.0.4`); requires `Authorization: Bearer <METRICS_TOKEN>` when configured | `200` |
| `GET /api/admin/telemetry` | Admin-only operational snapshot (RBAC protected) | `200` |

## 2. Recommended SLOs & Alert Thresholds

- **Availability**: ≥ 99.9% on `/api/health/ready` over rolling 5m window.
- **API Latency**: P95 < 250 ms (`krikbuzz_http_request_duration_seconds`).
- **Delivery Publish Latency**: P99 < 1,000 ms (`krikbuzz_ball_publish_duration_ms`).
- **WebSocket Rejections**: > 2% (`krikbuzz_ws_connections_rejected_total`) → check per-IP cap (`WS_MAX_CONNECTIONS_PER_IP`) or origin allowlist.
- **Commentary Queue Depth**: > 50 sustained for > 2m (`krikbuzz_commentary_queue_depth`) → check AI provider cooldown / 429 rate limits.
- **Redis Disconnected**: `krikbuzz_redis_connected == 0` for > 60s → check Upstash / Redis dashboard.

## 3. Incident Playbooks

### 3.1 Simulator Stopped or Lease Stuck
1. Check `GET /api/admin/telemetry` → inspect `simulator.running`, `simulator.ownerId`, `simulator.leaseMode`.
2. Leases expire automatically after **15 seconds** (`LEASE_TTL_MS`). If a previous replica crashed hard:
   - Wait 20 seconds or run:
     ```sql
     UPDATE public.matches
     SET sim_owner_id = NULL, sim_lease_expires_at = NULL, sim_running = FALSE
     WHERE id = 'demo';
     ```
   - Restart via admin API:
     `POST /api/matches/demo/simulate` with body `{ "action": "restart" }`.

### 3.2 AI Provider HTTP 429 / Outage
- `LlmService` automatically places any provider returning `429` into cooldown (honoring `Retry-After` or defaulting to 30s) and fails over to the next configured provider in `AI_PROVIDER=auto` order (`gemini` → `groq` → `openrouter`).
- Live ball delivery **never blocks** on AI.
- Once quota recovers, `CommentaryService.recoverPendingJobs()` automatically backfills deliveries missing accepted commentary every 60 seconds.
- Emergency kill-switch: set `AI_PROVIDER=none` and redeploy — play-by-play commentary, deterministic safety moderation, and strictly grounded DB Ask AI continue working normally.

### 3.3 Redis Disconnection
- Single-instance mode degrades gracefully to local in-memory pub/sub and PostgreSQL-row simulator lease.
- Multi-replica WebSocket cross-broadcasting requires Redis! Verify `REDIS_URL` connectivity, restart affected replicas, and confirm `krikbuzz_redis_connected == 1` on `/metrics`.

### 3.4 ESPNcricinfo RSS / CricketData API Outage
- `LiveCricketFeedService` caches responses and serves **stale-while-error** data with `realFeedStale: true` in `GET /api/matches`.
- Monitor `krikbuzz_live_feed_cache_total{result="stale"}` to spot upstream outages early.

## 4. Database Backups, Recovery & Rollback

### 4.1 Automated Backups (Supabase PostgreSQL)
- Enable **Daily Backups** + **Point-in-Time Recovery (PITR)** on Supabase Pro before public launch.
- Weekly logical snapshot verification (staging restore drill):
  ```bash
  pg_dump --format=custom --no-owner --dbname="$DIRECT_URL" > backup_$(date +%Y%m%d).dump
  pg_restore --clean --if-exists --dbname="$STAGING_DIRECT_URL" backup_YYYYMMDD.dump
  ```
- Verify row counts on `public.matches`, `public.balls`, `public.predictions`, `public.ai_commentary` after restore.

### 4.2 Migration Rollback Strategy
- Migrations live in `infrastructure/migrations/001..004_*.sql` and are additive/idempotent.
- Always apply new migrations to staging first and take a pre-migration snapshot (`pg_dump`).
- Never drop live columns directly in a single release; use expand → dual-write → backfill → contract.

## 5. Secret Rotation Procedure

Rotate **immediately** if any key was ever exposed in chat, logs, screenshots, or git history:
1. **Groq API Key**: Create new key in Groq Console → update `GROQ_API_KEY` on backend host → verify `/api/admin/telemetry` shows `ai.configuredProvider: groq` → revoke old key.
2. **Supabase Service Role Key**: Rotate JWT secret / service role key in Supabase Dashboard → update `SUPABASE_SERVICE_ROLE_KEY` on backend host (never expose as `NEXT_PUBLIC_*`) → redeploy API.
3. **Redis Password / Token**: Rotate in Upstash Console → update `REDIS_URL` / `UPSTASH_REDIS_REST_TOKEN` → restart API replicas.
4. **Metrics Token**: Rotate `METRICS_TOKEN` → update Prometheus scraper secret → redeploy API.

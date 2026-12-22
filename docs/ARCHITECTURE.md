# Architecture — KRIKBUZZ LIVE

## Component Diagram

```
[ Browser / PWA (Next.js 15 + TanStack Query + Zustand + WS Hook) ]
          │  REST (HTTPS)                     │  WebSocket (/ws?matchId=demo&since=seq)
          ▼                                   ▼
[ Express.js API + Dedicated WebSocket Hub (Persistent Node.js) ]
   ├── AuthService       ──► Supabase Auth (or local-dev scrypt+JWT when flagged non-prod)
   ├── MatchesRepository ──► PostgreSQL (`pg.Pool`, single data-access layer)
   ├── SimulatorService  ──► Redis Lease + Postgres Lease Row + Atomic Ball Tx
   ├── PredictionsService──► `SELECT ... FOR UPDATE` on `matches` row (zero lock race)
   ├── Chat & Moderation ──► Redis Lua Sliding-Window (5/10s) + Safety + AI Moderation
   ├── CommentaryService ──► Async Bounded Queue (never blocks ball broadcast!)
   ├── AskMatchService   ──► Intent → DB Facts → Prompt Shield → LLM → Numeric Validator
   └── RedisBusService   ──► Redis TCP Pub/Sub (`ioredis`) / Upstash REST / Local Dev Bus
```

## Critical Invariants

1. **Authoritative Database State**: All scoreboards, batting/bowling tables, fall of wickets, partnerships, extras, and run rates are derived deterministically from persisted `public.balls` records via `@krikbuzz/shared`'s `computeMatchScoreboard`.
2. **Globally Increasing Sequence**: `public.matches.last_seq` is incremented atomically inside the ball-insert transaction under `FOR UPDATE`, backed by `UNIQUE (match_id, seq)`. Even when `demo` starts a new match cycle (`current_cycle` increments), `seq` never resets.
3. **Race-Free Replay-to-Live Handoff**:
   - Confirm Redis/EventBus channel subscription **before** querying DB.
   - Buffer incoming live events while `state === 'replaying'`.
   - Capture PostgreSQL sequence watermark `MAX(seq)`.
   - Replay `(since, watermark]` in ascending `seq` order.
   - Drain buffered events with `seq > watermark && seq > lastSentSeq`.
   - Transition to `live` with automatic gap backfill if `incoming.seq > lastSentSeq + 1`.
4. **Atomic Prediction Locking**: Both `PredictionsService.submitPrediction` and `SimulatorService.stepOnce` acquire `FOR UPDATE` on the same `public.matches` row. Therefore, a prediction can never slip in after ball 1 of that over commits.
5. **Non-Blocking AI Pipeline**: Ball persistence and WebSocket broadcast finish strictly before commentary generation begins.
6. **Zero Competing ORMs**: Runtime PostgreSQL uses `pg.Pool` exclusively with parameterized SQL and explicit SQL migrations in `infrastructure/migrations/`.

# KRIKBUZZ LIVE

**"Every Ball. Every Moment. Every Fan."**

A production-grade, AI-powered real-time cricket match centre built as a TypeScript monorepo with Next.js 15 App Router, Express.js + native WebSockets (`ws`), Supabase PostgreSQL, Redis Pub/Sub, and multi-provider grounded AI (Gemini / Groq / OpenRouter).

---

## Architecture Overview

```
KRICKBUZZ/
├── packages/shared/       # @krikbuzz/shared — Types, Zod schemas, pure Cricket Engine
├── apps/api/              # @krikbuzz/api    — Express REST API, WebSocket Hub, Simulator, AI
├── apps/web/              # @krikbuzz/web    — Next.js 15 Hyper-Saturated Fluid Frontend (PWA)
├── infrastructure/
│   ├── migrations/        # Supabase PostgreSQL schema, RLS, Storage buckets, Demo seed
│   └── deployment/        # Railway, Vercel & deployment guide
├── tests/load/            # 50-client WebSocket load test (Node + k6)
└── docs/                  # Architecture, API, Scalability & Security documentation
```

## Key Features

- **Hyper-Saturated Fluid Design System**: Signature Cyber Yellow (`#FDE047`), Deep Onyx (`#0A0A0A`), glassmorphic `32px` cards, organic liquid hero transitions, tabular score numerals, and Framer Motion physics with `reduced-motion` support.
- **Always-On Demo Match (`demo`)**: Centralized backend simulator generating at least 1 delivery every 3 seconds, persisting first inside PostgreSQL transactions, auto-transitioning innings/cycles, and maintaining globally increasing `seq` numbers across cycles.
- **Race-Free WebSocket Replay-to-Live Handoff**: `/ws?matchId=demo&since=<seq>` confirms the Redis/EventBus subscription **before** taking a PostgreSQL sequence watermark, replays missed balls strictly in order, drains buffered live events without duplicates, and auto-backfills gaps.
- **Distributed Locking**: Redis atomic leases (`SET NX PX` + Lua compare-and-expire/delete) backed by PostgreSQL `matches.sim_owner_id` / `sim_lease_expires_at` prevents duplicate simulators across replicas.
- **Authoritative Cricket Scoring Engine**: Handles wides, no-balls, byes, leg byes, run-outs vs bowler wickets, strike rotation on odd runs & end of over, maidens, partnerships, fall of wickets, CRR, RRR, and integer-derived overs strings.
- **Atomic Over Predictions & Leaderboard**: Row-level `FOR UPDATE` locking eliminates races between submission and over lock. Exact = `10 pts`, Adjacent = `3 pts`, Miss = `0 pts`.
- **Moderated Fan Chat**: Redis sliding-window rate limit (`5 messages / 10 seconds / user` -> HTTP `429`), XSS sanitization, deterministic + AI moderation (`HTTP 422` for abusive/threatening/spam content), harmless banter permitted.
- **Non-Blocking AI Commentary**: `Persist ball → Broadcast ball → Queue commentary → Generate → Persist → Broadcast commentary`. Explicitly badges `AI Generated`, `AI Pending`, or `Verified · AI Unavailable`.
- **Database-Grounded Ask the Match**: Intent → SQL retrieval → verified facts → LLM/grounded explainer → numeric consistency check → response. Prompt-injection shielded; safely returns `"I don't have enough match data to answer that accurately yet."` when unsupported.

---

## Local Quick Start (With Supabase & Redis)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, and at least one AI key (`GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY`).

2. Install dependencies:
   ```bash
   npm install
   ```

3. Build shared package and run database migrations:
   ```bash
   npm run build:shared
   npm run db:migrate
   ```

4. Start API + Web in separate terminals:
   ```bash
   npm run dev:api   # http://localhost:4000 & ws://localhost:4000/ws
   npm run dev:web   # http://localhost:3000
   ```

### Local Development Without Docker or Cloud Credentials

For zero-cloud evaluation/testing (strictly **blocked** in `NODE_ENV=production`):
- Set `ALLOW_LOCAL_PGLITE=true` and `ALLOW_LOCAL_DEV_AUTH=true` in `.env` (`DATABASE_URL` empty).
- The API boots embedded real PostgreSQL 16 (PGlite), applies the exact repository SQL migrations (`001_initial_schema.sql`, `002_rls_policies.sql`, `004_seed_demo.sql`), and uses `crypto.scrypt` + `jose` JWTs.

### Using Docker Compose for Local Postgres + Redis

```bash
docker compose up -d
```

---

## Testing & Verification Commands

```bash
npm run build:shared
npm run typecheck
npm run lint
npm test              # Shared scoring unit tests + API/WS/DB integration tests
npm run build:api
npm run build:web

# 50-client concurrent WebSocket load test (with API running)
API_URL=http://127.0.0.1:4000 WS_URL=ws://127.0.0.1:4000/ws CLIENTS=50 BALLS=4 npm run test:load
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/SCALABILITY.md](docs/SCALABILITY.md), [docs/SECURITY.md](docs/SECURITY.md), and [infrastructure/deployment/DEPLOYMENT.md](infrastructure/deployment/DEPLOYMENT.md).

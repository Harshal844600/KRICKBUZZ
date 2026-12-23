<div align="center">

# ⚡ KRIKBUZZ LIVE

**Every Ball. Every Moment. Every Fan.**

*Har Ball. Har Six. Har Fan.*

A production-grade, AI-powered real-time cricket match centre engineered with Next.js 15, Express.js, native WebSockets, Supabase PostgreSQL, Redis Pub/Sub, Groq / Gemini / OpenRouter AI, and live cricket match feeds.

![Next.js](https://img.shields.io/badge/Next.js-15.5.31-0A0A0A?style=for-the-badge&logo=nextdotjs&logoColor=FDE047)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-0A0A0A?style=for-the-badge&logo=typescript&logoColor=FDE047)
![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL-0A0A0A?style=for-the-badge&logo=supabase&logoColor=22C55E)
![Redis](https://img.shields.io/badge/Redis-Pub%2FSub-0A0A0A?style=for-the-badge&logo=redis&logoColor=EF4444)
![WebSockets](https://img.shields.io/badge/WebSocket-Replay--Safe-FDE047?style=for-the-badge&logoColor=0A0A0A)
![Groq](https://img.shields.io/badge/AI-Groq%20%7C%20Gemini%20%7C%20OpenRouter-0A0A0A?style=for-the-badge&logoColor=FDE047)
[![Vercel Deployment](https://img.shields.io/badge/Live-Vercel-FDE047?style=for-the-badge&logo=vercel&logoColor=0A0A0A)](https://krickbuzz-i2min848c-harshalvidhate91-gmailcoms-projects.vercel.app/)

**[Open Krikbuzz Live on Vercel →](https://krickbuzz-i2min848c-harshalvidhate91-gmailcoms-projects.vercel.app/)**

<sub>*(Preview deployment URL — if prompted to sign in to Vercel, disable Deployment Protection in Vercel Project Settings or use your public production domain alias.)*</sub>

</div>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Application Routes](#application-routes)
- [REST & WebSocket API Contracts](#rest--websocket-api-contracts)
- [Testing & Performance Verification](#testing--performance-verification)
- [Security Highlights](#security-highlights)
- [Deployment](#deployment)
- [Current Status & Transparency](#current-status--transparency)
- [Documentation](#documentation)

---

## Overview

**KRIKBUZZ LIVE** combines a **Hyper-Saturated Fluid** design system (Cyber Yellow `#FDE047` & Deep Onyx `#0A0A0A`, `32px` glassmorphism, organic liquid hero transitions, night-match stadium floodlights, `IST` broadcast tickers) with serious real-time distributed systems engineering:

- **Real Live Cricket Scores & Auto-Resolved Scorecards** via ESPNcricinfo's official public RSS syndication feed (zero API key required, 60s refresh) merged with **CricketData.org `/v1/cricScore`** (`207+` matches in a single 30-min cached hit) to automatically promote live/RSS fixtures into full real-player 2-innings batting/bowling scorecards and on-demand official squads inside the app.
- **Always-On Demonstration Arena (`demo`)** backed by a centralized backend simulator generating deliveries every 3 seconds, persisting atomically to PostgreSQL, rotating innings and cycles infinitely with globally increasing sequence numbers, and broadcasting over WebSockets independently of connected browsers.
- **Race-Free Replay-to-Live WebSocket Handoff** eliminating missed or duplicate events on reconnect.
- **Database-Grounded AI** (Ask the Match, async non-blocking ball commentary, innings summaries, and chat safety moderation) with zero-hallucination numeric guards.

---

## Key Features

### Real-Time Match Centre & Cricket Feeds
- **Inline Live Scorecard Dashboard** (`/` & `/matches`) with real live scores, innings comparison bars, `IST` update timestamps, upcoming schedule countdowns, **Remind Me** alerts, and auto-resolved CricketData.org batting/bowling tables & on-demand official squad modals (zero developer API-key prompts in the UI).
- **Dedicated Real-Time Match Centre** (`/matches/[id]`) supporting both `real:*` and `rss:*` matches with live chase equations, pressure badges, 10-wicket stump meters, score-change timeline, full innings batting/bowling tables, and official squads.
- **Authoritative Cricket Scoring Engine** (`@krikbuzz/shared`) handling wides, no-balls, byes, leg byes, run-outs vs bowler-credited wickets, strike rotation on odd runs & end of over, maidens, partnerships, fall of wickets, CRR, RRR, and integer-derived overs strings.
- **Live Matchday Ticker & Broadcast Overlays** with `Asia/Kolkata` live `IST` clock, tricolor floodlight hairline, `POWERPLAY` / `MIDDLE OVERS` / `DEATH OVERS` phase badges, outcome-derived Team Momentum bar, and non-blocking celebration banners on fresh live `4` / `6` / `W` / `No-Ball` WebSocket events.
- **Orange Cap, Purple Cap & Partnership Spotlight** plus an **Over-by-Over Winning Bucket Timeline** showing which prediction bucket (`0-5`, `6-10`, `11+`) won each over.
- **1-Click Shareable PNG Matchday Poster** (`1200×630` rendered client-side via HTML5 Canvas).

### Interactive Fan Engagement
- **Dedicated Live Chat Arena (`/chat`)** & match sidebar with real-time WebSocket delivery, 1-tap Indian stadium chant chips, distributed sliding-window rate limit (**5 messages / 10 seconds / user → HTTP 429**), XSS sanitization, and deterministic + AI moderation (**HTTP 422** before broadcast).
- **Atomic Over Predictions (`/predictions`)** — *"CALL THE NEXT OVER."* Row-level `FOR UPDATE` locking guarantees zero race conditions between prediction submission and the first delivery of an over. Scoring: **Exact = 10 pts**, **Adjacent = 3 pts**, **Miss = 0 pts**.
- **Competitive Live Leaderboard (`/leaderboard`)** with deterministic tie-breakers (`points DESC`, `exact DESC`, `accuracy DESC`, `total ASC`, `username ASC`) and themed podium ranks (*Match Boss*, *Pitch Pundit*, *Superfan*).
- **Interactive Cricket Elements**:
  - **Live Wagon Wheel & 22-Yard Bounce Map** with clickable fielding zones, animated scattering stumps on wickets, and clickable delivery inspection.
  - **Super Over Arcade (`/play`)** — real `requestAnimationFrame` delivery physics (`Fast Yorker`, `Good Length Seam`, `Sharp Bouncer`, `Looping Off-Spin`, `Slower Cutter`), sweet-spot timing meter, Push/Drive/Loft shot selection (`1` / `2` / `3` + `Space`), 3 stadium difficulties (*Chinnaswamy*, *Wankhede*, *Eden Gardens*), and persistent high score.
  - **Cricket IQ Trivia Quiz** (on `/` and `/play`) with streak badges, explanations, and optional SFX.
  - **Stadium Shor Reaction Bar & Global Bat-Ball Click FX** with optional Web Audio bat-crack, stump-rattle, appeal, and double-beat **Dhol** sound effects (toggleable via navbar or `Ctrl+K`).
  - **Collapsible Quick Matchday Dock** & **`Ctrl+K` Command Palette** for instant navigation and quick controls.

### AI Intelligence (Multi-Provider, Non-Blocking)
- Supports **Groq** (`openai/gpt-oss-20b` with `reasoning_effort: "low"` and free-tier RPM pacing), **Google Gemini**, and **OpenRouter** via `AI_PROVIDER`.
- **Ask the Match (`/ask`)**: `Question → Intent → Structured SQL Retrieval → Verified Facts → Prompt-Injection Shield → LLM Explainer → Numeric Consistency Check → Answer`. Includes browser **Web Speech API voice input** with typed fallback. Refuses unsupported queries safely with *"I don't have enough match data to answer that accurately yet."*
- **Async Ball Commentary**: `Persist Ball → Broadcast Ball → Queue Commentary → Generate → Persist → Broadcast Update`. Clearly distinguishes `AI Generated`, `AI Pending`, and `Verified · AI Unavailable`.
- **Verified Innings Summaries** automatically generated and persisted when an innings concludes.

### PWA & Operations
- Mobile-first **Web App Manifest** (with shortcuts), **Service Worker (`krikbuzz-live-v3`)** static/scorecard caching (`updateViaCache: 'none'`), safe-area bottom navigation & bottom-sheet modals/chat, snap carousels, iOS `16px` input zoom fix, install prompt, and honest **offline stale-data banner** (never displays cached data as live).
- Remote-safe API/WebSocket resolution that blocks `localhost` / private-LAN calls from public cloud origins (prevents browser Local Network Access prompts).
- Standalone preview banners on `/ask` and `/chat` when `NEXT_PUBLIC_API_URL` isn't attached yet, plus direct Supabase Auth fallback & resend-confirmation UX.
- Protected **Admin Telemetry Console (`/admin`)** with server-side RBAC, simulator controls (`start`, `stop`, `restart`, `step`), active WS clients, DB counts, moderation stats, AI job metrics, and recent error ring buffer.

---

## Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│              Next.js 15 App Router / PWA (apps/web)                  │
│   @supabase/ssr · TanStack Query · Zustand · Framer Motion · RHF     │
└───────────────┬───────────────────────────────────┬──────────────────┘
                │ HTTPS REST (/api/*)               │ WebSocket (/ws?matchId=demo&since=seq)
                ▼                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│         Express.js API + Dedicated WebSocket Hub (apps/api)          │
│                                                                      │
│  AuthService       ──► Supabase Auth (or local-dev scrypt+JWT)       │
│  MatchesRepository ──► PostgreSQL via pg.Pool (single SQL layer)     │
│  LiveCricketFeed   ──► CricketData.org API / ESPNcricinfo Public RSS │
│  SimulatorService  ──► Redis Lease + Postgres Lease + FOR UPDATE Tx  │
│  Predictions/LB    ──► Atomic Over-Locking + Deterministic Ranking   │
│  Chat & Moderation ──► Redis Lua 5/10s RL + Safety + AI Moderation   │
│  AI Pipeline       ──► Non-Blocking Queue (Groq / Gemini / OpenRtr)  │
│  WebSocketHub      ──► Sub Confirm → Watermark → Replay → Drain Live │
└───────────────┬───────────────────────────────────┬──────────────────┘
                │                                   │
                ▼                                   ▼
   ┌─────────────────────────┐         ┌─────────────────────────┐
   │   Supabase PostgreSQL   │         │  Upstash / Managed      │
   │  RLS + SQL Migrations   │         │  Redis (Pub/Sub + Lua)  │
   │  + Storage Buckets      │         │                         │
   └─────────────────────────┘         └─────────────────────────┘
```

### Key Reliability Guarantees
- **Authoritative DB Scoring**: Scoreboards, batting/bowling stats, extras, partnerships, and fall of wickets are always computed deterministically from persisted `public.balls` records.
- **Monotonic Sequencing Across Cycles**: `matches.last_seq` increments atomically under `FOR UPDATE` backed by `UNIQUE (match_id, seq)` — never resets across demo cycle rollovers.
- **Zero-Race Replay-to-Live Handoff**: Redis/EventBus subscription is awaited **before** capturing the PostgreSQL sequence watermark; buffered live events are drained strictly above the watermark with deduplication and automatic gap backfill.
- **Single-Leader Simulator**: Redis atomic leases (`SET NX PX` + Lua compare-and-renew/release) paired with PostgreSQL lease columns prevent duplicate simulator instances across horizontal replicas.

---

## Repository Structure

```text
KRICKBUZZ/
├── packages/
│   └── shared/                 # @krikbuzz/shared — Types, Zod schemas, pure Cricket Engine & unit tests
├── apps/
│   ├── api/                    # @krikbuzz/api — Express REST API, WebSocket Hub, Simulator, AI & integration tests
│   ├── web/                    # @krikbuzz/web — Next.js 15 App Router frontend, serverless live-scores API, cricScore resolver, PWA & Supabase SSR helpers
├── infrastructure/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_rls_policies.sql
│   │   ├── 003_storage_buckets.sql
│   │   ├── 004_seed_demo.sql
│   │   └── 005_fix_profiles_rls_recursion.sql
│   └── deployment/             # Railway, Vercel & production deployment guide
├── tests/
│   ├── e2e/                    # Playwright end-to-end tests
│   └── load/                   # Node 50-client WS load test + k6 script
├── docs/                       # ARCHITECTURE.md, API.md, SCALABILITY.md, SECURITY.md
├── .github/workflows/ci.yml    # GitHub Actions CI pipeline
├── docker-compose.yml          # Optional local Postgres 16 + Redis 7 stack
├── vercel.json                 # Root Vercel monorepo build/output configuration
└── .env.example
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js `15.5.31` (App Router), React `19`, TypeScript (strict), Tailwind CSS, Radix UI, Framer Motion, TanStack Query, Zustand, React Hook Form, Zod, Recharts, Lucide Icons, `@supabase/ssr` |
| **Backend** | Node.js `>=20`, Express.js, TypeScript (strict), `ws` (native WebSockets), Zod, Helmet, CORS, structured JSON logging |
| **Database & Auth** | Supabase PostgreSQL (`pg.Pool`, parameterized SQL, explicit migrations, RLS, escalation-guard trigger), Supabase Auth, Supabase Storage *(with local non-prod `PGlite` + `scrypt`/`jose` JWT mode for zero-cloud testing)* |
| **Redis** | Upstash Redis / managed Redis via `ioredis` (TCP Pub/Sub, Lua distributed locks & sliding-window rate limits) + `@upstash/redis` REST fallback |
| **AI / LLM** | Provider abstraction for **Groq** (`openai/gpt-oss-20b`), **Google Gemini** (`gemini-2.0-flash`), and **OpenRouter** |
| **Live Cricket Data** | **ESPNcricinfo public RSS** (`livescores.xml`, keyless) + **CricketData.org** (`/v1/cricScore`, `/v1/match_scorecard`, `/v1/match_squad`) with automatic RSS→`cricScore` team & score matching |
| **Testing & DevOps** | Vitest, Supertest, PGlite, Playwright, Node & k6 load tests, Dockerfile, GitHub Actions, Railway & Vercel configs |

---

## Quick Start

### Prerequisites
- Node.js **20+** (`npm` 10+)
- On Windows PowerShell where script execution is restricted, use `npm.cmd` and `npx.cmd`.

### 1. Install Dependencies
```bash
npm install
npm run build:shared
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (backend) and create `apps/web/.env.local` (frontend **public** keys only — never put secrets in `NEXT_PUBLIC_*`).

### 3. Run Database Migrations (Supabase / PostgreSQL)
Apply the SQL files in order via `npm run db:migrate` (with `DIRECT_URL` configured) or the Supabase SQL Editor:
1. `infrastructure/migrations/001_initial_schema.sql`
2. `infrastructure/migrations/002_rls_policies.sql`
3. `infrastructure/migrations/003_storage_buckets.sql`
4. `infrastructure/migrations/004_seed_demo.sql`
5. `infrastructure/migrations/005_fix_profiles_rls_recursion.sql` *(adds non-recursive `SECURITY DEFINER` role helpers to fix `42P17` on `public.profiles`)*

### 4. Start API + Web Locally
```bash
# Terminal 1 — Backend API & WebSocket Hub (http://localhost:4000, ws://localhost:4000/ws)
npm run dev:api

# Terminal 2 — Next.js Frontend (http://localhost:3000)
npm run dev:web
```

### Optional: Local Zero-Cloud Mode (Development Only)
For quick local evaluation without Docker or hosted Postgres (strictly blocked when `NODE_ENV=production`), set inside `.env`:
```env
DATABASE_URL=
ALLOW_LOCAL_PGLITE=true
ALLOW_LOCAL_DEV_AUTH=true
ADMIN_BOOTSTRAP_EMAILS=admin@krikbuzz.live
```
The API boots embedded PostgreSQL 16 (PGlite) applying the exact repository SQL migrations and serves real salted `scrypt` + `jose` JWT auth. Sign up at `/auth/signup` with `admin@krikbuzz.live` to unlock `/admin`.

### Optional: Docker Compose (Local Postgres + Redis)
```bash
docker compose up -d
```

---

## Environment Variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Web + API | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Web + API | Supabase publishable key (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **API Only** | Server-side privileged Supabase operations |
| `DATABASE_URL` | **API Only** | Pooled PostgreSQL URI (Supabase Transaction Pooler `:6543`) |
| `DIRECT_URL` | **API Only** | Direct PostgreSQL URI (`:5432`) for running SQL migrations |
| `REDIS_URL` | **API Only** | TCP TLS Redis URL (`rediss://...`) for Pub/Sub, locks & rate limiting |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | **API Only** | Optional Upstash REST credentials |
| `AI_PROVIDER` | **API Only** | `groq` \| `gemini` \| `openrouter` \| `auto` \| `none` |
| `GROQ_API_KEY` / `GROQ_MODEL` | **API Only** | Groq key & model (default `openai/gpt-oss-20b`) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | **API Only** | Google Gemini key & model |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | **API Only** | OpenRouter key & model |
| `CRICKETDATA_API_KEY` | **API Only** | Optional CricketData.org key for real player squads & full batting/bowling scorecards |
| `SHOW_ONLY_REAL_MATCHES` | **API Only** | `true` hides the local demo simulation from `/api/matches` when real feeds are active |
| `NEXT_PUBLIC_API_URL` | Web | Backend REST base URL (`http://localhost:4000`) |
| `NEXT_PUBLIC_WS_URL` | Web | Backend WebSocket URL (`ws://localhost:4000/ws`) |
| `CORS_ORIGINS` | **API Only** | Allowed frontend origins (comma-separated) |
| `ALLOW_LOCAL_PGLITE` / `LOCAL_PGLITE_DATA_DIR` | **API Only (dev)** | Optional disk-persistent embedded PostgreSQL 16 for zero-cloud testing (blocked in production) |
| `LOCAL_DEV_JWT_SECRET` | **API Only (dev)** | Persistent JWT signing secret so local dev logins survive API restarts |
| `SIMULATOR_AUTO_START` | **API Only** | Auto-start `demo` simulator on API boot (`true`) |
| `SIMULATOR_BALL_INTERVAL_MS` | **API Only** | Delivery interval in ms (default `3000`) |

---

## Application Routes

| Route | Description |
| --- | --- |
| `/` | Editorial Cyber Yellow hero, interactive nets mini-game, Live T20 & inline Scorecard Hub, features bento, Ask AI showcase, Cricket IQ Quiz |
| `/live` | Full real-time Match Centre for `demo` (Scoreboard, Stadium Shor, Orange/Purple Cap spotlight, Over Timeline, Wagon Wheel & Pitch Map, Ball Feed, Full Scorecard, Predictions, Rankings, Recharts Analytics, Chat, Ask AI, PNG Poster Export) |
| `/matches` | Match Discovery & full inline Live Scorecard Hub |
| `/matches/[id]` | Match-specific live centre or archive scorecard |
| `/chat` | Dedicated full-screen real-time moderated Fan Chat Arena |
| `/play` | Interactive **Super Over Arcade** & **Cricket IQ Trivia Quiz** |
| `/predictions` | Dedicated *"CALL THE NEXT OVER."* prediction arena |
| `/leaderboard` | Live podium rankings & accuracy table |
| `/ask` | Grounded *"ASK THE MATCH."* AI studio with voice input |
| `/profile` | Fan stats, rank, profile editor & prediction history |
| `/admin` | Protected RBAC operations console & simulator controls |
| `/auth/login`, `/auth/signup` | High-contrast split authentication screens |

---

## REST & WebSocket API Contracts

All mandatory endpoints are preserved:

- `GET /api/health` → `{ "status": "ok" }`
- `GET /api/health/live` & `GET /api/health/ready` → dependency readiness checks
- `POST /api/auth/signup` & `POST /api/auth/login` → `{ token, refreshToken, user }`
- `GET /api/matches` → live & upcoming matches (real feed first, optional `SHOW_ONLY_REAL_MATCHES=true`)
- `GET /api/matches/real/:cricApiId/squad` & `/scorecard` → CricketData.org live squads & batting/bowling tables
- `GET /api/live-scores` & `GET /api/live-scores/[id]` *(Next.js server routes, `force-dynamic`)* → merged ESPNcricinfo RSS + CricketData `/v1/cricScore` feed with automatic `rss:*` → real player scorecard resolution (`?includeSquad=1` for on-demand squads)
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [...] }` strictly ascending
- `WS /ws?matchId=<id>&since=<seq>` → race-free replay + live `ball`, `commentary`, `chat`, `scoreboard`, `leaderboard`, `innings_summary`, `system` events
- `POST /api/matches/:id/predictions` → atomic over-lock prediction (`0-5` \| `6-10` \| `11+`)
- `GET /api/matches/:id/leaderboard` → deterministic ranked standings
- `POST /api/matches/:id/chat` → `5/10s` RL (`429`), moderated (`422`), approved persisted & broadcast
- `POST /api/matches/:id/ask` → grounded `{ answer, intent, grounded, factsUsed, provider }`
- `POST /api/matches/:id/simulate` → admin-only simulator control (`start`, `stop`, `restart`, `step`)

Full request/response schemas are documented in [docs/API.md](docs/API.md).

---

## Testing & Performance Verification

```bash
npm run build:shared
npm run typecheck
npm run lint
npm test              # Shared unit tests + real PostgreSQL/WS integration tests
npm run build:api
npm run build:web

# 50-client concurrent WebSocket load test (with API running)
API_URL=http://127.0.0.1:4000 WS_URL=ws://127.0.0.1:4000/ws CLIENTS=50 BALLS=5 npm run test:load
```

### Executed Local Verification Summary

| Suite | Result |
| --- | --- |
| `@krikbuzz/shared` unit tests (Vitest) | **10 / 10 passed** (scoring rules, extras, run-outs, maidens, strike rotation, chase, prediction buckets, simulator invariants) |
| `@krikbuzz/api` integration & hardening tests (Vitest + Supertest + PGlite running repo SQL) | **21 / 21 passed** (8 integration + 13 hardening: health, auth/RBAC/role-escalation guard, HttpOnly cookies & CSRF guard, predictions/duplicate-`409`/lock-`409`, WS replay-to-live ordering, dual-instance lease mutex, Cycle 1→2 rollover with monotonic `seq`, commentary recovery sweep, `429` cooldown gating, Ask AI hallucination & prompt-injection guards, moderation `422` + `5/10s` RL `429`, RSS `fast-xml-parser` XXE/URL allowlist, Prometheus `/metrics`) |
| 50-client concurrent WS load test (`tests/load/ws-load-test.mjs`, local loopback) | **50 / 50 connected (100%)**, **200 / 200 ball events**, **0 duplicates**, **0 sequence gaps**, **replay verified**, **P50: 7 ms · P95: 9 ms · P99: 9 ms**, client heap delta **3.17 MB** |
| `@krikbuzz/web` strict TypeScript, ESLint 9 CLI & Next.js build | **0 errors, 0 warnings** (`16` static routes + dynamic `/matches/[id]`, `/api/live-scores`, `/api/live-scores/[id]`, Middleware `96.5 kB`) |
| Live Groq verification (`openai/gpt-oss-20b`) | Verified live `generated / groq` ball commentary & grounded Ask the Match responses |
| Live merged cricket feed verification (`ESPNcricinfo RSS` + `CricketData /v1/cricScore`) | Verified live locally (**22 matches**, `source: cricketdata_api`), including auto-resolving `rss:1539526` → `326c2a50-1e06-4aa2-9f59-aff7271fb9c4` (*New Zealand Women vs Bangladesh Women* 3rd ODI full 2-innings real-player scorecard) with zero API-key UI prompts |

---

## Security Highlights

- Server-side token & RBAC verification (Bearer JWT **or** `HttpOnly; SameSite=Lax; Secure` session cookies + CSRF origin guard for cookie mutations; never trusts client-supplied `userId` or `role`).
- Per-IP rate limiting across global API, auth brute-force (`/api/auth/*`), Ask AI quota (`/api/matches/:id/ask`), chat (`5/10s`), and WebSocket connection caps (`WS_MAX_CONNECTIONS_PER_IP`).
- Hardened RSS parsing (`fast-xml-parser` with `DOCTYPE`/`ENTITY` rejection, Zod schema validation, and `https://*.espncricinfo.com` URL allowlist).
- Prometheus `/metrics` endpoint (timing-safe `METRICS_TOKEN` protection in production), optional `SENTRY_DSN` error reporting hook, and durable AI commentary recovery sweep with HTTP `429` cooldown gating.
- Supabase Row Level Security (`002_rls_policies.sql`) across all public tables + `trg_prevent_role_escalation` trigger.
- Parameterized SQL queries, Zod payload validation, XSS chat sanitization, Helmet headers, strict production `CORS_ORIGINS`, WebSocket `Origin` check, `100kb` JSON body limit, request-ID correlation, and log secret redaction.
- Hard startup guard refusing `ALLOW_LOCAL_DEV_AUTH` and `ALLOW_LOCAL_PGLITE` in `NODE_ENV=production`.
- Prompt-injection shielding + numeric grounding validation inside Ask the Match.
- Next.js upgraded to patched **`15.5.31`** (mitigates `CVE-2025-66478`).

See [docs/SECURITY.md](docs/SECURITY.md) for details.

---

## Deployment

Recommended persistent production topology (never deploy WebSockets as ordinary serverless functions):
- **Frontend (Live Vercel Deployment)**: [https://krickbuzz-i2min848c-harshalvidhate91-gmailcoms-projects.vercel.app/](https://krickbuzz-i2min848c-harshalvidhate91-gmailcoms-projects.vercel.app/) *(configured via root `vercel.json` + `apps/web/vercel.json`; disable Vercel Deployment Protection or bind your custom/production domain for unauthenticated public access)*
- **Backend API + WebSocket Hub**: Railway / Render / Fly.io (`apps/api/Dockerfile`, `infrastructure/deployment/railway.toml`)
- **Database, Auth & Storage**: Supabase PostgreSQL
- **Redis**: Upstash Redis (`REDIS_URL=rediss://...`)

Follow [infrastructure/deployment/DEPLOYMENT.md](infrastructure/deployment/DEPLOYMENT.md) for step-by-step instructions.

---

## Current Status & Transparency

| Component | Status |
| --- | --- |
| Full monorepo, UI/UX, mobile PWA, cricket engine, SQL migrations, non-recursive RLS (`002` + `005`), API, WS hub, simulator, arcade & quiz | Implemented, tested (`31/31` Vitest + 50-client WS load test) & running locally |
| Vercel Frontend Deployment ([Live Link](https://krickbuzz-i2min848c-harshalvidhate91-gmailcoms-projects.vercel.app/)) | Deployed from `main` (`vercel.json` + `apps/web/vercel.json`, `sw.js v3`, remote `localhost`/LAN blocking). *Note: unauthenticated HTTP probes to this preview URL currently return Vercel SSO login (`Login – Vercel`); disable Deployment Protection or share your public production alias for open public access.* |
| `@supabase/ssr` client/server/middleware (`apps/web`) + direct Auth fallback | Configured with project URL & publishable key; resend-confirmation UX live |
| Live Groq AI (`openai/gpt-oss-20b`) | Configured in gitignored `.env` & verified live (with HTTP `429` cooldown gating) |
| Real live cricket scores & auto-resolved scorecards (ESPNcricinfo RSS + CricketData.org `/v1/cricScore`) | Active & verified live locally (`22` matches, `rss:1539526` auto-resolves to full 2-innings real-player scorecard with zero API-key UI prompts). Add server-only `CRICKETDATA_API_KEY` to Vercel Env Vars to unlock full player scorecards in the cloud. |
| Remote Supabase `profiles` RLS patch (`005_fix_profiles_rls_recursion.sql`) | Ready in repo — run once in Supabase SQL Editor to resolve `42P17` recursion |
| Remote Express/WS Backend + Upstash Redis (`DATABASE_URL`, `REDIS_URL`) | Deployment configs ready (`apps/api/Dockerfile`, `railway.toml`); not yet deployed publicly |
| Playwright E2E suite (`tests/e2e/krikbuzz.spec.ts`) | Updated with mobile overflow & `/api/live-scores` checks — Chromium not installed in this environment |
| Web Push Notification backend & 100k-fan WAN load test | Optional / future scale milestone (see [docs/SCALABILITY.md](docs/SCALABILITY.md)) |

---

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [REST & WebSocket API Reference](docs/API.md)
- [OpenAPI 3.1 Specification](docs/openapi.yaml)
- [Operations & Incident Runbook](docs/RUNBOOK.md)
- [Scalability Strategy (100k Concurrent Fans)](docs/SCALABILITY.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment Guide](infrastructure/deployment/DEPLOYMENT.md)

---

<div align="center">

Built with **Cyber Yellow (`#FDE047`)**, **Deep Onyx (`#0A0A0A`)**, and real-time engineering discipline.

</div>

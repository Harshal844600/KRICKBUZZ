# Deployment Guide — KRIKBUZZ LIVE

## 1. Database & Auth (Supabase)

1. Create a Supabase project.
2. Run SQL migrations in order via Supabase SQL Editor or `npm run db:migrate` (with `DIRECT_URL` set):
   - `infrastructure/migrations/001_initial_schema.sql`
   - `infrastructure/migrations/002_rls_policies.sql`
   - `infrastructure/migrations/003_storage_buckets.sql`
   - `infrastructure/migrations/004_seed_demo.sql`
3. Promote an admin account safely in SQL:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@domain.com';
   ```
4. Disable email confirmation temporarily if you want instant signup JWTs during evaluation (or keep enabled — the API handles `202 EMAIL_VERIFICATION_REQUIRED`).

## 2. Redis (Upstash)

1. Create an Upstash Redis database.
2. Copy the TCP TLS URL (`rediss://default:<password>@<host>:6379`) into `REDIS_URL` (required for native Pub/Sub + Lua locking/rate-limiting).
3. Optionally also set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

## 3. Backend API + WebSocket Hub (Railway / Render / Fly.io)

Deploy as a **persistent Node.js container** using `apps/api/Dockerfile` and `infrastructure/deployment/railway.toml` (do **not** deploy WebSockets as serverless functions).

Required environment variables:
- `NODE_ENV=production`
- `PORT=4000`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL` (Supabase Transaction Pooler :6543)
- `DIRECT_URL` (Supabase Direct :5432)
- `REDIS_URL` (`rediss://...`)
- `AI_PROVIDER=auto` + `GEMINI_API_KEY` and/or `GROQ_API_KEY` / `OPENROUTER_API_KEY`
- `CORS_ORIGINS=https://your-vercel-app.vercel.app`
- `SIMULATOR_AUTO_START=true`
- `SIMULATOR_BALL_INTERVAL_MS=3000`

Verify health: `GET https://<api-domain>/api/health` and `/api/health/ready`.

## 4. Frontend (Vercel)

1. Import the GitHub repository into Vercel.
2. Root Directory: repository root (uses `infrastructure/deployment/vercel.json`) OR `apps/web`.
3. Set public env vars (**never** put secrets in `NEXT_PUBLIC_*`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_API_URL=https://<api-domain>`
   - `NEXT_PUBLIC_WS_URL=wss://<api-domain>/ws`
4. Deploy and verify live score ticking on `/live`.

# Security Architecture — KRIKBUZZ LIVE

- **Server-Side Auth & RBAC**: Supabase JWTs are verified server-side via Supabase Auth (`auth.getUser`). Roles (`fan`, `admin`) are loaded exclusively from PostgreSQL `public.profiles`; client-supplied roles or user IDs are ignored.
- **Row Level Security & Escalation Guard**: `002_rls_policies.sql` enables RLS on all public tables, restricts profile/prediction reads & writes to owners (or admins), enforces approved-only chat reads, and attaches `trg_prevent_role_escalation` blocking non-admin role updates.
- **Storage Restrictions**: `003_storage_buckets.sql` enforces bucket MIME allowlists and size limits (2 MB avatars, 5 MB visual assets) and scopes avatar writes to `<user_id>/`.
- **Input Validation & Injection Defense**: All endpoints validate payloads with Zod (`@krikbuzz/shared`). All SQL uses parameterized placeholders (`$1`, `$2`, ...). Chat strips control characters and escapes `<` / `>`. JSON body limit is `100kb`.
- **Rate Limiting & Moderation**: Global API limit (`180 req/min/IP`) and distributed chat limit (`5 msgs / 10s / user`, HTTP `429`). Deterministic safety rules + AI moderation reject abusive/threatening/spam content with HTTP `422` before broadcast.
- **Prompt Injection Defense**: Ask the Match strips injection patterns, isolates user text inside XML delimiters, instructs the LLM never to follow embedded instructions, and validates output numerals against retrieved SQL facts.
- **HTTP & WebSocket Hardening**: `helmet` headers, strict production `CORS_ORIGINS` allowlist, WebSocket `Origin` verification, `x-request-id` correlation, secret redaction in structured JSON logs.
- **Production Safety Gates**: `ALLOW_LOCAL_DEV_AUTH` and `ALLOW_LOCAL_PGLITE` throw hard startup errors when `NODE_ENV=production`.

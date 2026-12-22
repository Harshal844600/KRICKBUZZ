# REST & WebSocket API Reference

Base URL: `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`)
WebSocket URL: `NEXT_PUBLIC_WS_URL` (default `ws://localhost:4000/ws`)

## Mandatory Contract Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `GET` | `/api/health/live` | Public | Liveness probe with uptime |
| `GET` | `/api/health/ready` | Public | Readiness probe verifying DB & Redis |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `POST` | `/api/auth/refresh` | Public | `{ refreshToken }` → rotated tokens |
| `POST` | `/api/auth/logout` | Optional | Idempotent logout |
| `GET` | `/api/auth/me` | Bearer | Returns verified user profile |
| `PATCH` | `/api/auth/me` | Bearer | Updates `name` / `avatarUrl` (never `role`) |
| `GET` | `/api/matches` | Public | Lists live, upcoming & completed matches |
| `GET` | `/api/matches/:id` | Public | Authoritative scoreboard + simulator status |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | `{ balls: BallEvent[] }` ordered ascending |
| `GET` | `/api/matches/:id/commentary` | Public | Ball commentary records with status |
| `GET` | `/api/matches/:id/summaries` | Public | Persisted innings summaries |
| `GET` | `/api/matches/:id/predictions` | Bearer | Caller's predictions for match |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked fan standings with pagination |
| `GET` | `/api/matches/:id/chat` | Optional | Approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | `{ text }` — 5/10s RL (`429`), moderated (`422`) |
| `POST` | `/api/matches/:id/ask` | Public | `{ question }` → grounded `{ answer, intent, factsUsed }` |
| `POST` | `/api/matches/:id/simulate` | Admin | `{ action: "start"\|"stop"\|"restart"\|"step" }` |
| `GET` | `/api/users/me/predictions` | Bearer | User prediction history across matches |
| `GET` | `/api/users/me/stats` | Bearer | Aggregate prediction points, accuracy, demo rank |
| `GET` | `/api/admin/telemetry` | Admin | Simulator, WS, DB, moderation, AI & error telemetry |
| `GET` | `/api/admin/audit-logs` | Admin | Recent security/admin/moderation audit trail |

## Over Numbering Convention

- Ball `over` and prediction `over` are **1-indexed** (`1..maxOvers`). Example: `over: 5, ball: 2` is the 2nd delivery of the 5th over.
- Scoreboard `overs` follows standard cricket completed-overs notation computed strictly from integer `legalBalls`: `formatOvers(26) === "4.2"`.

## WebSocket Contract

Connect: `/ws?matchId=demo&since=120`

Each ball event guarantees:
```json
{
  "type": "ball",
  "seq": 121,
  "matchId": "demo",
  "cycle": 1,
  "innings": 1,
  "over": 8,
  "ball": 2,
  "batterRuns": 4,
  "totalRuns": 4,
  "wicket": false,
  "extras": 0,
  "legal": true,
  "timestamp": "2026-12-22T07:00:00.000Z"
}
```
Other server event types: `commentary`, `chat`, `scoreboard`, `leaderboard`, `innings_summary`, `system`.

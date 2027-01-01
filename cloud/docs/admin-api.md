# Admin API

The admin site is a React app in `web/`, served by the Rust service together with this JSON API. `/v1/*` for Background does not change, see [contract.md](../../docs/contract.md).

## Serving

- The service reads the built app from `WEB_DIR` (default `web/dist`). Existing files are served as they are. Every other `GET` outside `/api` and `/v1` returns `index.html`, so browser routes work after a reload. Unknown `/api` and `/v1` paths return `404`.
- `index.html` is `no-store`. Files under `/assets/` have hashed names and are cached for a year.
- Every page has `Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. No external fonts, scripts or images.

## Rules

- JSON in and out, all `/api` responses `no-store`. Session cookie `sid`: `HttpOnly`, `SameSite=Strict`, `Secure` unless `COOKIE_INSECURE=1`.
- Every `POST` and `DELETE` needs the header `x-csrf-token`. The token comes from `GET /api/session`. The token before login and the one after login differ.
- Errors: `{ "error": "<code>" }`. Codes: `bad_request` 400, `confirm_mismatch` 400, `unauthenticated` 401, `wrong_login` 401, `bad_csrf` 403, `not_found` 404, `conflict` 409, `too_many_attempts` 429, `internal` 500. Errors never contain request content.
- Times are UTC, for example `2026-12-31T07:02:00.000Z`. The app shows WIB. `day` is a WIB date `YYYY-MM-DD`.
- Numbers are JSON numbers. A value nobody reported is `null`, shown as "tidak tersedia", never `0`.
- `tool` is the ID, for example `claude_code`. Names come from `/api/options`.

## Session

- `GET /api/session` → `{ "admin": "admin" | null, "csrf": "..." }`. Always `200`; sets the login cookie `lc` when logged out.
- `POST /api/login` `{ "username", "password" }` → `204`. `401 wrong_login`, `429 too_many_attempts`.
- `POST /api/logout` → `204`.

## Options

`GET /api/options`:

```json
{
  "tools": [{ "id": "claude_code", "name": "Claude Code", "supported": true }],
  "teams": [{ "id": 1, "name": "Engineering" }],
  "users": [{ "id": 1, "name": "Dimas" }],
  "accounts": ["ai@kantor.example"],
  "projects": ["api-kantor"]
}
```

## Reports

All take the optional filters `from`, `to` (WIB dates, inclusive), `team`, `user` (IDs), `account`, `tool`, `project`. An invalid filter value returns `400`.

- `GET /api/reports/accounts` → `{ "rows": [Row] }`: `tool, account, user_id, user, requests, tokens_input, tokens_output, tokens_cache_read, tokens_cache_write, tokens_reasoning, cost_usd_estimate`.
- `GET /api/reports/daily` → `{ "rows": [Row] }`, newest day first: `day, user_id, user, active_seconds, sessions, tokens_input, tokens_output, tokens_cache_read, tokens_cache_write, tokens_reasoning, lines_added, lines_removed, commits, pull_requests, projects (string list), cost_usd_estimate`.
- `GET /api/reports/sessions` → `{ "rows": [Row] }`, newest first: `key_id, tool, session_id, started_at, last_active_at, user, account, projects (string list), models (string list), requests, tokens_input, tokens_output, cost_usd_estimate`.
- `GET /api/reports/export.csv?kind=accounts|daily|sessions` plus the filters → CSV download with the current columns and formula protection.
- `GET /api/session-detail?key=1&tool=codex&session=...` → `404` when empty. Records `lihat_chat` in the audit when any chat content is returned.

```json
{
  "tool": "codex",
  "session_id": "s1",
  "requests": [{
    "occurred_at": "2026-12-31T07:02:00.000Z", "account": "ai@kantor.example", "user": "Dimas",
    "tool_version": "0.146.0", "request_id": "r1", "prompt_id": "p1", "provider": "openai", "model": "gpt-5",
    "status": "ok", "error": null, "attempt": 1,
    "tokens_input": 12000, "tokens_output": 900, "tokens_cache_read": 0, "tokens_cache_write": 0, "tokens_reasoning": null,
    "cost_usd_estimate": null, "duration_ms": 2400, "ttft_ms": 600, "reasoning_effort": null, "service_tier": null,
    "project": "api-kantor", "path": "/work/api-kantor", "repo": null, "branch": "main",
    "prompt": null, "response": null,
    "tools": [{ "name": "Read", "success": true, "duration_ms": 12, "input": null, "output": null }]
  }],
  "activity": [{ "occurred_at": "2026-12-31T07:02:00.000Z", "account": "ai@kantor.example", "metric": "lines_added", "value": 320 }]
}
```

`tools` is `null` when there is no chat content. `input` and `output` can be any JSON.

## Management

- `GET /api/accounts` → `{ "rows": [{ "id", "tool", "account", "active", "registered_at", "quota": [{ "window", "used_percent", "resets_at" }] | null, "quota_at" }] }`
- `POST /api/accounts` `{ "tool", "account" }` → `201`. Unsupported tool `400`. An already registered pair is `409`.
- `POST /api/accounts/{id}/active` `{ "active": false }` → `204`
- `DELETE /api/accounts/{id}` `{ "confirm": "<account typed again>" }` → `204`. Deletes all its data. `400 confirm_mismatch` deletes nothing.
- `GET /api/people` → `{ "teams": [{ "id", "name" }], "users": [{ "id", "name", "team_id" }] }`
- `POST /api/teams` `{ "name" }` → `201`, `POST /api/teams/{id}` `{ "name" }` → `204`. A duplicate team name is `409`.
- `POST /api/users` `{ "name", "team_id": 1 | null }` → `201`, `POST /api/users/{id}` with the same body → `204`
- `GET /api/keys` → `{ "rows": [{ "id", "user_id", "user", "name", "created_at", "revoked_at", "last_data_at" }] }`
- `POST /api/keys` `{ "user_id", "name" }` → `201 { "key": "aut_..." }`, shown this one time only.
- `POST /api/keys/{id}/revoke` → `204`
- `GET /api/audit` → `{ "rows": [{ "at", "admin", "action", "target" }] }`, newest first.

Audit entries stay as they are now for every one of these actions.

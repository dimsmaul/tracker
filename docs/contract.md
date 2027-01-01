# Contract: Background to Cloud

JSON over HTTPS. Authentication: `Authorization: Bearer <key>`. Field names are exact. A value the tool did not report is `null`, never `0`.

## GET /v1/config

`200`:

```json
{
  "user": "Rafi",
  "key_name": "Rafi - MacBook",
  "accounts": [
    { "tool": "codex", "account": "ai@kantor.example", "registered_at": "2026-12-31T03:00:00Z" },
    { "tool": "claude_code", "account": "dev@kantor.example", "registered_at": "2026-12-31T03:00:00Z" }
  ]
}
```

Only active registrations are listed. A registration is a pair of `tool` and `account`: the same account under another tool is not registered. `account` is the login identity the tool exposes, normally an email, otherwise a username. It is trimmed and lowercased, 1 to 254 characters, and never a token or API key.

`tool` is one of `claude_code`, `codex`, `copilot`, `antigravity`, `opencode`, `kimi`, `zai`. For now only `claude_code` and `codex` can be registered. Events for the other tools are `rejected`. `401` means the key is unknown or revoked.

## POST /v1/events

Request: `{ "events": [Event] }`, 1 to 100 events, body at most 4 MiB.

`200`: `{ "results": [{ "id": "...", "status": "accepted" }] }`, in request order. Status is `accepted`, `duplicate` or `rejected`.

`400` malformed, `401` bad key, `413` too large. Error bodies and logs never contain request content.

An event is `rejected` when its `tool` and `account` pair is not active, or when `occurred_at` is before that pair's `registered_at`.

## Event

```json
{
  "id": "64 lowercase hex characters",
  "kind": "request",
  "tool": "claude_code",
  "tool_version": "2.1.162",
  "account": "dev@kantor.example",
  "session_id": "string",
  "occurred_at": "2026-12-31T07:02:00.000Z",
  "request": {
    "request_id": "string",
    "prompt_id": "string or null",
    "provider": "anthropic",
    "model": "string",
    "tokens_input": 1200,
    "tokens_output": 300,
    "tokens_cache_read": 0,
    "tokens_cache_write": 0,
    "tokens_reasoning": null,
    "cost_usd_estimate": 0.0123,
    "duration_ms": 2400,
    "ttft_ms": 600,
    "status": "ok",
    "error": null,
    "attempt": 1,
    "reasoning_effort": null,
    "service_tier": null
  },
  "project": { "name": "api-kantor", "path": "/work/api-kantor", "repo": null, "branch": "main" },
  "content": {
    "prompt": "string or null",
    "response": "string or null",
    "tools": [{ "name": "Read", "success": true, "duration_ms": 12, "input": null, "output": null }]
  },
  "activity": null,
  "quota": null
}
```

- `id` = SHA-256 hex of `tool`, `account`, `session_id` and `request_id` joined with `\n`. For activity, `request_id` is replaced by `metric`, `window_start` and `occurred_at`, also joined with `\n`. For quota it is replaced by `occurred_at`.
- `request_id`: the provider's ID. A Claude Code request that failed before it got one uses `client_request_id`, otherwise its timestamp and event number.
- `prompt_id`: the same for every request of one prompt.
- `kind`: `request`, `activity` or `quota`. `tool`: as listed above. `status`: `ok`, `error` or `cancelled`.
- `tokens_input` excludes cache tokens for every tool, so Codex values have the cached part subtracted. `tokens_output` includes reasoning, and `tokens_reasoning` is the part of it spent on reasoning.
- `project` and `content` may be `null`. `content` is `null` when the tool's session file has no entry for the request.
- For `kind: "activity"`, `request`, `project` and `content` are `null`, and `activity` is:

```json
{ "metric": "lines_added", "value": 320, "window_start": "2026-12-31T07:00:00.000Z" }
```

`metric`: `active_seconds`, `lines_added`, `lines_removed`, `commits` or `pull_requests`. `value` is the increase within the window.

- For `kind: "quota"`, `session_id` is `quota`, `occurred_at` is when the tool read the quota, every other part is `null`, and `quota` has 1 to 16 windows:

```json
[{ "window": "five_hour", "used_percent": 20.5, "resets_at": "2026-12-31T12:00:00.000Z" }]
```

`window`: `five_hour`, `seven_day`, `seven_day_opus`, `seven_day_sonnet` or `<n>_minutes`. The Cloud keeps only the newest reading of each account. An older or repeated one is `duplicate`.

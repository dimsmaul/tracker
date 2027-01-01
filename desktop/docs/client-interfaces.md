# Client interfaces

Fixed boundaries between the four parts of `desktop/app/`, so they can be written at the same time. Each writer edits only its own folder. A needed change to this file is reported, not made.

| Folder | Namespace | Contents | API doc written by its owner |
|---|---|---|---|
| `desktop/app/core/` | `tracker.core` | Decoding, filter, session tracking, masking, event IDs, queue and sent history. No network, no login files. | `client-core-api.md` |
| `desktop/app/setup/` | `tracker.setup` | Tool and login detection, settings file, key storage, tool config changes, LaunchAgent or systemd user service | `client-setup-api.md` |
| `desktop/app/background/` | `tracker.background` | `main`, local HTTP server, config refresh, sending | none |
| `desktop/app/desktop/` | `tracker.desktop` | `main`, window | none |

The Blood package is `tracker`, with its root in `desktop/app/`. The core writer owns `desktop/app/package.blood`, based on the manifest in `findings-blood.md`. Each API doc is written before the code it describes and lists exact signatures, including `needs` and `fails`.

Background uses core and setup. Desktop uses setup and the local HTTP API, and never opens the database.

## Files

Folder: `$HOME/Library/Application Support/AI Usage Tracker/` on macOS, `$HOME/.config/ai-usage-tracker/` on Linux, mode `0700`.

- `settings.json`, mode `0600`, written by setup:

```json
{
  "cloud_url": "https://tracker.kantor.example",
  "port": 43127,
  "desktop_token": "64 hex characters",
  "profiles": [
    { "tool": "claude_code", "dir": "/absolute/config/dir", "token": "64 hex characters" }
  ]
}
```

- `tracker.db`, opened only by Background through core.
- `backup/`, copies of tool configs from before Setup.
- `bin/tracker-background`, copied there by Setup.

`profiles` holds only profiles the employee consented to. The port and tokens are random and made by Setup. Accounts are never written here. On macOS the cloud key is only in the Keychain: service `ai-usage-tracker`, account `cloud-key`. On Linux it is only in the file `key` in the same folder, mode `0600`.

## Setup functions

Names and data are fixed. Effects are chosen by the setup writer and recorded in its API doc.

- `scan_tools() -> List<ToolLogin>`: all installed tools and profiles, including unsupported tools.
- `read_login(tool, dir) -> ToolLogin`: one profile, cheap enough to call every 2 seconds.
- `ToolLogin { tool: str, dir: str, supported: bool, state: str, account: Option<str> }`. `state` is `logged_in`, `logged_out`, `no_account` (API key or similar) or `unknown`. `account` is trimmed and lowercased, and present only for `logged_in`.
- `load_settings`, `save_settings`, `load_key`, `save_key`, `delete_key`.
- `find_conflict(tool, dir) -> Option<str>`: names the existing telemetry setting that blocks Setup.
- `install(cloud_url, key, profiles) -> List<InstallResult>` and `uninstall()`. `InstallResult { tool: str, dir: str, ok: bool, message: str }`.

Reading an account name must never keep, log or return anything else from a login file.

## Local HTTP API, served by Background on 127.0.0.1

Telemetry, header `x-tracker-token: <profile token>`. The token decides the profile:

- `POST /v1/logs`, `POST /v1/metrics`: OTLP JSON. Always answers quickly. `401` for an unknown token.
- `POST /v1/traces`: answers `200` with `{}` and drops the body unread. Codex puts a `traceId` on its log records only while a trace exporter is on, and core needs that ID to match a turn with the session file.

Desktop, header `x-tracker-token: <desktop_token>`:

- `GET /local/status`

```json
{
  "state": "running",
  "user": "Rafi",
  "last_sent_at": "2026-12-31T07:02:00.000Z",
  "queued": 0,
  "sent_today": 42,
  "discarded": 18,
  "config_refreshed_at": "2026-12-31T07:00:00.000Z",
  "accounts": [{ "tool": "codex", "account": "ai@kantor.example" }],
  "profiles": [{ "tool": "codex", "dir": "/absolute/config/dir", "last_telemetry_at": null }]
}
```

`state` is `running`, `key_rejected`, `config_expired` or `cloud_unreachable`. `accounts` lists registered accounts only. `discarded` is a count since Background started, held in memory only.

- `GET /local/sent?limit=100&before=<cursor>`: newest first, last 7 days.

```json
{
  "items": [{ "cursor": 120, "status": "sent", "sent_at": "2026-12-31T07:02:01.000Z", "body": "the exact event JSON posted to the Cloud, as a string" }],
  "next": null
}
```

- `GET /local/usage`: totals for today and the six days before it, as WIB dates, computed from the stored events. Rejected events are left out, queued ones are included.

```json
{
  "days": [{ "day": "2027-01-01", "usage": Usage }],
  "total": Usage,
  "tools": [{ "name": "codex", "usage": Usage }],
  "models": [{ "name": "gpt-5", "usage": Usage }],
  "projects": [{ "name": "api-kantor", "usage": Usage }]
}
```

`Usage` is `{ "requests": 12, "tokens_input": 1000, "tokens_output": 200, "tokens_cache_read": 5000, "tokens_cache_write": null, "cost_usd_estimate": 0.42, "requests_with_cost": 9 }`. `days` always has seven entries, oldest first. A sum is `null` when no request reported the value, except on a day without requests, where all values are `0`. Lists are sorted by total tokens, highest first; `name` is `null` when unknown.

In `/local/sent`, `status` is `queued`, `sent` or `rejected`. `sent_at` is `null` while queued. `body` is the stored text itself, never rebuilt. Desktop filters by date, tool, account and project on its side.

# Client core API (`tracker.core`, `client/core/`)

Call from other namespaces as `tracker.core.<name>`. Times are `now: i64`, Unix milliseconds (`std.time.wall_ns() / 1000000`).
`tool` is `"claude_code"` or `"codex"`; anything else is ignored. `dir` is the absolute profile config dir and identifies the profile.
Core does no network, reads no login file, never logs, and its errors carry no payload.

## Database

```blood
pub fn prepare_store(dir: str) -> str needs { std.sys.Fs, std.sys.Process } fails { std.sys.IoError, std.sys.Nonzero }
pub fn store_init() needs { sql.Db } fails { sql.Error }
```

`prepare_store` takes `$HOME/Library/Application Support/AI Usage Tracker` (the parent must exist), creates it `0700` and `tracker.db` `0600`, and returns the database path for `sql.sqlite.Open(path, sql.sqlite.OpenOptions {})`. Existing folder and file are tightened to the same modes with `/bin/chmod`. Then call `store_init` once. Deleting rows (purge, revoked account) runs `VACUUM`, because `sql.sqlite` has no `secure_delete`.

## Collector (one owner, all memory state)

```blood
pub fn Collector.new() -> Collector
pub fn Collector.load_config(mut c: Collector, body: str, now: i64) -> bool needs { sql.Db } fails { sql.Error }
pub fn Collector.observe_login(mut c: Collector, tool: str, dir: str, account: Option<str>, now: i64)
pub fn Collector.observe_quota(mut c: Collector, tool: str, account: str, reading: QuotaReading, now: i64)
pub fn Collector.logs(mut c: Collector, tool: str, dir: str, body: str, now: i64)
pub fn Collector.metrics(mut c: Collector, tool: str, dir: str, body: str, now: i64)
pub fn Collector.tick(mut c: Collector, now: i64) needs { std.sys.Fs, sql.Db } fails { sql.Error }
```

- `load_config`: `body` is the raw `200` body of `/v1/config`. `false` means malformed and nothing changed. On `true` it also deletes queue and history of accounts no longer active.
- `observe_login`: pass `account` only when `ToolLogin.state == "logged_in"`, else `.None`. Call every 2 s for every profile in settings.
- `observe_account(id, email)`: call for every entry of `claude_accounts`. Telemetry from the Claude desktop app (`service.name` is `claude-code-desktop`) has no email, only `user.account_uuid`. Its account is looked up here and is not compared with the login file, because the app signs in separately. An unknown ID is dropped.
- `observe_quota`: pass `ToolLogin.quota` of the signed in account. Unregistered accounts, readings from before registration and repeated readings are ignored. Codex quota needs no call, it comes from the session file.
- `logs` / `metrics`: feed the raw OTLP JSON. In memory only, never fails. `metrics` ignores Codex.
- `tick`: decides held items, reads session files, stores accepted events, purges rows older than 7 days.

A `Collector` is a plain value. HTTP handlers should pass `(tool, dir, body)` to the single task that owns it (channel or mutex).

## Order in Background

1. `prepare_store`, open the DB, `store_init`, `Collector.new()`.
2. `GET /v1/config` then `load_config`; repeat every 5 minutes (every 10 s until the first config loads, unless the key is rejected). The list expires 24 h after the last `true`.
3. `observe_login` for every profile **before** serving telemetry (a first sighting counts as a change, so requests that started earlier are dropped).
4. Loop: every 2 s `observe_login` per profile, then `tick`. Route `/v1/logs`, `/v1/metrics` to `logs`, `metrics`.
5. Send loop: `store_batch`, POST `request_body(rows)`, `store_mark` per result. Stop on `401`.

Order matters: a request is accepted only after a login observation at least 5 s after it ended.

## Sending

```blood
pub enum Status { Queued, Accepted, Duplicate, Rejected }
pub fn status_from(name: str) -> Option<Status>
pub struct Stored { seq: i64, id: str, tool: str, account: str, occurred_ms: i64, created_ms: i64, sent_ms: i64, status: str, body: str }
pub fn store_batch() -> Vec<Stored> needs { sql.Db } fails { sql.Error }
pub fn request_body(rows: Vec<Stored>) -> str
pub fn store_mark(id: str, status: Status, now: i64) needs { sql.Db } fails { sql.Error }
pub fn store_purge(now: i64) needs { sql.Db } fails { sql.Error }
```

`store_purge` deletes rows older than 7 days; `tick` already calls it, so Background calls it only while the key is rejected. `store_batch` returns at most 100 queued rows and about 4 MB. `request_body` is `{"events":[...]}` with the stored text unchanged. Pass each result's `status` string through `status_from`.

## Desktop endpoints

```blood
@derive(std.Json) pub struct SentItem { cursor: i64, status: str, sent_at: Option<str>, body: str }
@derive(std.Json) pub struct SentPage { items: Vec<SentItem>, next: Option<i64> }
pub fn store_sent(limit: u64, before: Option<i64>) -> SentPage needs { sql.Db } fails { sql.Error }

pub struct Counts { queued: u64, sent_today: u64, last_sent_at: Option<str> }
pub fn store_counts(day_start: i64) -> Counts needs { sql.Db } fails { sql.Error }

@derive(std.Json) pub struct AccountRef { tool: str, account: str }
pub struct CoreStatus { user: Option<str>, config_expired: bool, config_refreshed_at: Option<str>, accounts: Vec<AccountRef>, discarded: u64 }
pub fn Collector.status(c: Collector, now: i64) -> CoreStatus
pub fn Collector.last_telemetry_at(c: Collector, tool: str, dir: str) -> Option<str>
```

```blood
@derive(std.Json) pub struct Usage { requests: u64, tokens_input: Option<u64>, tokens_output: Option<u64>, tokens_cache_read: Option<u64>, tokens_cache_write: Option<u64>, cost_usd_estimate: Option<f64>, requests_with_cost: u64 }
@derive(std.Json) pub struct DayUsage { day: str, usage: Usage }
@derive(std.Json) pub struct NamedUsage { name: Option<str>, usage: Usage }
@derive(std.Json) pub struct UsageReport { days: Vec<DayUsage>, total: Usage, tools: Vec<NamedUsage>, models: Vec<NamedUsage>, projects: Vec<NamedUsage> }
pub fn store_usage(now: i64) -> UsageReport needs { sql.Db } fails { sql.Error }
```

`/local/usage` is `std.json.encode(store_usage(now))`, as specified in `client-interfaces.md`. It reads stored rows only: unregistered accounts are never stored and `load_config` deletes removed ones.

`/local/sent` is `std.json.encode(store_sent(limit, before))`: newest first, status `queued`, `sent` or `rejected`. `limit` is clamped to 1..500.
`/local/status`: Background adds `state` (`key_rejected` and `cloud_unreachable` are its own; `config_expired` when `CoreStatus.config_expired`) and `profiles`. `day_start` is local midnight in Unix ms. `config_expired` is also true before the first config.

## When `content` is not null

Content follows the request: an accepted request sends its own prompt, response and tool calls, also in a resumed or compacted session. Older history in the session file is never sent, and neither are compaction summaries. A new answer can still quote older history.

The only test is whether the request's account is registered. A session that switched accounts sends content for its registered requests and nothing for the others. A prompt typed under an unregistered account is never sent.

Claude Code: the entry is found by `requestId` and the prompt by `promptId`. No file or no matching entry: no content for that request.

Codex: needs `conversation_starts`, and finds the turn by `trace_id`. Text is attached only to the last request of a completed turn.

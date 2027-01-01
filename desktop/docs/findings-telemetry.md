# Telemetry findings: Claude Code 2.1.162, Codex 0.146.0

Evidence labels: **observed** (captured 2026-12-31, one print/exec run with one tool call per tool), **source** (binary strings or tag `rust-v0.146.0`), **docs**, **inference**.

## Verdict

| Tool | Email on every model request | Limit |
|---|---|---|
| Claude Code | Yes with claude.ai OAuth login (observed: 3 of 3 `api_request`, every log event and data point). No with API key, auth token, Bedrock and similar (source). | The email is the account cached in the config file, not proof of which credential signed the request. |
| Codex | Yes on log events of model requests with ChatGPT login (observed: 3 of 3 `response.completed`). No with API key or header auth (source). | Fixed when the session is created (source). Metrics and traces never carry it. |

## Where the email sits

| | Claude Code | Codex |
|---|---|---|
| Level | log record and metric data point attribute `user.email` | log record attribute `user.email` |
| Resource / scope | never | never |
| Without email | none seen | `codex.api_request` for `GET /models`, the metrics-client log line, all metrics, all trace spans |

## Email freshness (inference from source, not tested live)

- Claude Code: attributes are rebuilt for each event and data point from `oauthAccount` in the in-memory global config (`~/.claude.json`, or `.claude.json` under `CLAUDE_CONFIG_DIR`), refreshed by a 1 s file poll. A login in another window probably relabels an open session, including requests finishing around the switch.
- Observed: a run that failed with `Not logged in · Please run /login` (no `CLAUDE_CONFIG_DIR`, clean environment) still stamped an email on its events, a different one from the successful run. So email alone does not mean the request was authenticated.
- Codex: `account_email` is copied into the session telemetry at session creation (`core/src/session/session.rs`). A later account switch keeps the old email in that session.

## Events and metrics observed

Claude Code. Log records named in attribute `event.name` (body is `claude_code.<name>`). Common attributes: `user.id`, `user.email`, `user.account_uuid`, `user.account_id`, `organization.id`, `session.id`, `terminal.type`, `event.timestamp`, `event.sequence`. Resource: `service.name`, `service.version`, `os.type`, `os.version`, `host.arch`. Scope `com.anthropic.claude_code.events`.

| Event | Extra attributes |
|---|---|
| `hook_registered` | `hook_event`, `hook_type`, `hook_source`, `hook_matcher` |
| `user_prompt` | `prompt.id`, `prompt`, `prompt_length` |
| `api_request` | `prompt.id`, `request_id`, `model`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `cost_usd`, `cost_usd_micros`, `duration_ms`, `speed`, `query_source` |
| `api_error` (failed run) | `prompt.id`, `model`, `error`, `duration_ms`, `attempt`, `speed`, `query_source`; no `request_id` |
| `tool_decision` | `prompt.id`, `tool_name`, `tool_use_id`, `decision`, `source` |
| `tool_result` | `prompt.id`, `tool_name`, `tool_use_id`, `success`, `duration_ms`, `tool_input`, `tool_input_size_bytes`, `tool_result_size_bytes` |

Metrics, all delta (temporality 1), monotonic sums: `claude_code.session.count` (`start_type`), `claude_code.cost.usage` USD (`model`, `query_source`), `claude_code.token.usage` (`type`=input/output/cacheRead/cacheCreation, `model`, `query_source`), `claude_code.active_time.total` s (`type`=cli). Docs only, not produced here: `lines_of_code.count` (`type`=added/removed), `commit.count`, `pull_request.count`, `code_edit_tool.decision`.

Codex. Name is attribute `event.name`; `body` is null; `timeUnixNano` is `"0"`, use `event.timestamp`. Common: `conversation.id`, `app.version`, `auth_mode`, `originator`, `user.account_id`, `user.email`, `terminal.type`, `model`, `slug`. Resource: `service.name`, `service.version`, `env`, `host.name`, SDK fields.

| Event | Extra attributes |
|---|---|
| `codex.conversation_starts` | `provider_name`, `reasoning_effort`, `reasoning_summary`, `approval_policy`, `sandbox_policy`, `mcp_servers`, `auth.env_*` |
| `codex.startup_phase` | `startup.phase`, `startup.status`, `duration_ms` |
| `codex.user_prompt` | `prompt`, `prompt_length` |
| `codex.websocket_connect` / `_request` | `duration_ms` (send/connect only), `success`, `endpoint` (connect), `auth.*` |
| `codex.sse_event` kind `response.completed` | `input_token_count`, `output_token_count`, `cached_token_count`, `cache_write_token_count`, `reasoning_token_count`, `tool_token_count` (= total), `ttft_ms`, `model_reasoning_effort` |
| `codex.turn_ttft` | `duration_ms` |
| `codex.tool_decision` | `tool_name`, `call_id`, `decision`, `source` |
| `codex.tool_result` | `tool_name`, `call_id`, `arguments`, `output`, `duration_ms`, `success`, `mcp_server`, `mcp_server_origin` |
| `codex.api_request` (only `/models` here) | `duration_ms`, `http.response.status_code`, `success`, `attempt`, `endpoint`, `auth.*` |

Codex metrics (delta sums and histograms, none with email or a session ID): `thread.started`, `conversation.turn.count`, `turn.token_usage` (`token_type`), `turn.e2e_duration_ms`, `turn.ttft/ttfm.duration_ms`, `tool.call(.duration_ms)`, `tool.unified_exec`, `websocket.request/event(.duration_ms)`, plus startup, sqlite, MCP, skills, shell snapshot, rollout and memory internals, all prefixed `codex.`.

## Contract field sources

"CC" is a `api_request` log record, "CX" the `response.completed` log record.

| Field | Claude Code | Codex |
|---|---|---|
| `tool_version` | `service.version` | `app.version` |
| `email` | `user.email` | `user.email` |
| `session_id` | `session.id` | `conversation.id` |
| `occurred_at` | `event.timestamp` | `event.timestamp` |
| `request_id` | `request_id` (`api_error` without one: `prompt.id` + `event.sequence`) | not available over websocket; synthesize from `conversation.id` + `event.timestamp`. HTTP transport has `auth.request_id` on `api_request` (source) |
| `provider` | constant `anthropic` | `provider_name` on `conversation_starts` |
| `model` | `model` | `model` |
| `tokens_input` | `input_tokens` (excludes cache) | `input_token_count` (includes cached) |
| `tokens_output` | `output_tokens` | `output_token_count` (includes reasoning) |
| `tokens_cache_read` / `_write` | `cache_read_tokens` / `cache_creation_tokens` | `cached_token_count` / `cache_write_token_count` |
| `tokens_reasoning` | session assistant `usage.output_tokens_details.thinking_tokens`, same on every entry of one `requestId` | `reasoning_token_count` |
| `cost_usd_estimate` | `cost_usd` | not available (0.149.0 adds turn-level `codex.turn_cost`) |
| `duration_ms` | `duration_ms` | not available per request (turn: session `task_complete.duration_ms`) |
| `ttft_ms` | `ttft_ms`, from 2.1.268 | `ttft_ms` |
| `status`, `error` | `api_request` = ok, `api_error` = error; `request_status` = failed or cancelled, from 2.1.349 | `error.message` present = error (source); cancelled not available |
| `attempt` | only on `api_error` | only on `api_request` (starts at 0) |
| `reasoning_effort` | not seen on haiku (`effort`, docs) | `model_reasoning_effort` |
| `service_tier` | `speed` only; session `usage.service_tier` | `service_tier` attribute when set (source; absent here) |
| `project.path`, `name` | session `cwd` | session `session_meta.cwd` / `turn_context.cwd` |
| `project.branch` | session `gitBranch` (`HEAD` outside a repo) | `session_meta.git.branch` (source; absent outside a repo) |
| `project.repo` | not available (`vcs.*` 2.1.269; else read git) | `session_meta.git.repository_url` (source) |
| `content.prompt` | `user_prompt.prompt` with `OTEL_LOG_USER_PROMPTS=1` (observed) | `codex.user_prompt.prompt` with `otel.log_user_prompt=true` (observed) |
| `content.response` | session assistant `text` blocks; telemetry needs 2.1.193 | session `response_item` assistant `output_text`; telemetry needs 0.158.0 (`log_agent_responses`, `codex.agent_response`) |
| `tools[]` name, success, duration | `tool_result` | `tool_result` |
| `tools[].input` / `output` | `tool_input` (`OTEL_LOG_TOOL_DETAILS=1`, truncated) / session `tool_result` | `arguments` / `output`, always sent, not gated by the prompt flag (source) |
| activity `active_seconds`, `lines_*`, `commits`, `pull_requests` | metrics above (only `active_time` observed) | not available |

## Join rules

Claude Code (all exact, observed). File: `<config dir>/projects/<cwd-slug>/<session.id>.jsonl`.

- `api_request.request_id` = assistant entry `requestId` (one entry per content block; count usage once).
- `user_prompt` `prompt.id` = user entry `promptId`.
- `tool_use_id` = `tool_use.id` / `tool_result.tool_use_id`.
- The `generate_session_title` request has an `api_request` but no transcript entry.
- `message.uuid` on telemetry needs 2.1.214.

Codex. File: `~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<conversation.id>.jsonl`.

- Session: `conversation.id` = `session_meta.id` (exact).
- Turn: log record `traceId` = `event_msg/task_started.trace_id` on `user_prompt`, `websocket_request`, outer `tool_result` (exact, observed).
- Tool: outer `tool_result.call_id` = session `call_id`. Nested code-mode calls (`exec-...`) are not in the file.
- Request: **no exact ID**. `response.completed` has an empty `traceId` and no response ID. Token counts matched `token_count.last_token_usage` exactly, which is a heuristic join.
- From 0.158.0 `codex.agent_response` carries `turn.id` and `item.id` (= session message `id`) (source).

## Gaps and traps

1. Claude email identifies the cached account, not the signing credential. Register-check plus "drop when unsure" cannot detect a mismatch from telemetry alone.
2. API-key sessions of both tools have no email, so they are never recorded.
3. Codex sends a startup warm-up `response.completed` with 0 output tokens that the session file does not count. Whether it is billed is unknown.
4. Codex code mode reports one command twice: `exec` and nested `exec_command`.
5. Codex `tool_result` carries raw commands and output to the collector; the client must drop them for unregistered emails.
6. Claude `OTEL_*` variables in a repository's settings files are ignored (docs); they belong in user or managed settings. Versions before 2.1.349 do not log some cancelled or failed requests (docs).
7. Not tested: account switch in an open session, interactive TUI and IDE modes, API errors in Codex, resume, subagents.

## Fixtures

`client/fixtures/{claude_code,codex}/`: `logs.json`, `metrics.json`, `session.jsonl` are trimmed and anonymised captures (registered email `ai@kantor.example`; free text is `x`). `handmade_*_logs.json` are hand-made variants: unregistered email, missing email, one session with two emails.

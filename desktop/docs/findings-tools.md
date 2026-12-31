# Findings: other tools (Task 2b)

Researched 2026-12-31 to 2027-01-01. No login file, database or session file was opened; no status command that prints account data was run.

Marks: [D] official docs, [S] public source, [O] observed on this Mac (version/help/path only), [3P] third-party report, [I] inferred.

Installed [O]: Copilot CLI 1.0.98, VS Code 1.134.0, VSCodium 1.143, Antigravity.app (no `agy`), OpenCode 1.3.17, Kimi Code 0.27.0, Claude Code 2.1.162, Codex 0.146.0.

## Verdicts

A "condition" must hold before the tool is built. "Unproven" means dropped until a live test shows otherwise.

| Tool | Account identity | Login change detection | Usage source | Account proven per request | Verdict |
| --- | --- | --- | --- | --- | --- |
| Claude Code | email (OAuth only) | `claude auth status`; OTel `auth` event | OTel | yes for plain OAuth; unproven with custom base URL or token | supported with a condition |
| Codex | email (ChatGPT only) | app-server `account/read` | OTel | unproven after a switch inside an open session | supported with a condition |
| Copilot in VS Code | GitHub login | `user.name` on each agent span | OTel | yes, by trace [I]; needs live test | supported with a condition: VS Code 1.140+ and identity capture on |
| Copilot CLI | GitHub login | `~/.copilot/config.json` | OTel | unproven on 1.0.98 | supported with a condition: a version that emits `user.name` |
| Antigravity CLI (`agy`) | Google email | statusline JSON `email` | transcript file, statusline | unproven (no request ID) | not supported |
| Antigravity app | no official source | not found | transcript file | no | not supported |
| OpenCode | no email or username | `auth.json` modification time | plugin events | no | not supported |
| Kimi Code | email optional, else nickname | credentials file modification time | `wire.jsonl`, hooks | no | not supported |
| Z.ai (GLM) | API key only | none | the host tool | no | not supported |

## Claude Code and Codex: login changes

- Claude: `claude auth status` prints JSON with `loggedIn`, `authMethod`, `apiProvider`, `email` [3P, 2.1.259] ([report](https://github.com/xsovad06/sova/issues/933)). API key and `CLAUDE_CODE_OAUTH_TOKEN` sessions have no email [3P].
- `claude_code.auth` is logged when `/login` or `/logout` completes, with `action` and `success` [D] ([monitoring](https://code.claude.com/docs/en/monitoring-usage)). Presence in 2.1.162 and after `claude auth logout` in a shell: not verified.
- Watch `~/.claude.json` key `oauthAccount.emailAddress` [3P]; tokens are in the Keychain, or `~/.claude/.credentials.json` [D] ([auth](https://code.claude.com/docs/en/authentication)). `.claude.json` also holds project names: parse only that key. `CLAUDE_CONFIG_DIR` gives separate accounts [D].
- Risk: `ANTHROPIC_AUTH_TOKEN` and API keys take precedence over the `/login` account [D]. Docs say API-key sessions carry no identity, but whether `user.email` is still sent when a token or base URL override coexists with an OAuth login: not found. If it is, GLM traffic is booked to the Claude account. Until tested, drop requests whose model is not `claude-*` [I].
- Codex: `codex login status` names the method, not the account [3P]. Ask `codex app-server` with `account/read` `{"refreshToken": false}`: returns `account.type`, `email`, `planType` [3P, 0.167] ([PR](https://github.com/sonichi/sutando/pull/6729)).
- `~/.codex/auth.json` holds tokens; watch only its modification time. With `cli_auth_credentials_store = keyring` or `auto` it may not change [D] ([auth](https://developers.openai.com/codex/auth)), so also poll.
- Codex OTel events carry `user.email` and `user.account_id` [S] ([shared.rs](https://github.com/openai/codex/blob/rust-v0.146.0/codex-rs/otel/src/events/shared.rs)). Both are fixed when the session is created [S] ([session.rs](https://github.com/openai/codex/blob/rust-v0.146.0/codex-rs/core/src/session/session.rs)), independent of model provider. If auth is reloaded mid-session the label could be stale [I]; test with the Task 2 switch.

## GitHub Copilot (CLI and VS Code)

- Detect: `copilot --version`; `~/.copilot` (`%USERPROFILE%\.copilot`, `COPILOT_HOME`) [D]. VS Code: `code --version`; in 1.134 the extension is inside the app at `Contents/Resources/app/extensions/copilot` [O]. VSCodium Copilot support: not checked.
- Account: no status command found. `~/.copilot/config.json` has `lastLoggedInUser {host, login}` and `loggedInUsers[]`, begins with `//` comment lines, and holds tokens only when there is no keychain [3P] ([layout](https://github.com/fleetdm/fleet/issues/60613); storage [D] [auth](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/authenticate-copilot-cli)). `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN` silently override it, and `gh` is a fallback [D], so this file is not proof.
- Usage: OTel, off by default, OTLP/HTTP JSON or JSON-lines file [O] (`copilot help monitoring`). `chat` span: `gen_ai.response.id` (request ID), `gen_ai.conversation.id`, model, input/output/cache/reasoning tokens, duration; `github.copilot.cost` is a multiplier, not money, so `cost_usd_estimate` is `null`; prompt and response with content capture [D] ([reference](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference)). No cwd in the CLI; VS Code adds `github.copilot.git.branch` and `.repository` [D].
- Identity: capture adds `user.name` = GitHub login (plus OS user and host name, which the tracker must discard) [D] ([managed settings](https://docs.github.com/en/copilot/reference/enterprise-managed-settings-reference)). Enable with `COPILOT_OTEL_CAPTURE_IDENTITY=true`, managed `telemetry.capture.identity`, or VS Code `github.copilot.chat.otel.captureIdentity` (Local harness only) [D] ([VS Code](https://code.visualstudio.com/docs/agents/guides/monitoring-agents)).
- Versions: the VS Code setting is absent in 1.134 and 1.136/1.138, present in 1.140+ [S] (extension `package.json`). For Copilot CLI the minimum version: not found; 1.0.98 help lists no identity variable [O].
- Local harness puts `user.name` on `invoke_agent` spans, not `chat` spans [D]; join them by trace ID and hold `chat` spans until the parent arrives [I]. No name means drop. Local harness is due for removal in February 2027 [D]; under Agent Host the name appears only when the bundled runtime emits it [D].
- Switching: from 1.0.129, `/user switch` keeps other sessions and in-progress requests on their original accounts [D] ([changelog](https://github.com/github/copilot-cli/blob/main/changelog.md)). Older behaviour: not found.
- Fallback: hook payloads carry no account [D] ([hooks](https://docs.github.com/en/copilot/reference/hooks-configuration)). An SDK extension in `~/.copilot/extensions/` gets per-call `assistant.usage` without an account [D]; current SDK source has `session.account.getActive` [S] ([rpc.ts](https://github.com/github/copilot-sdk/blob/main/nodejs/src/generated/rpc.ts)). Session-bound but still a separate call, and not verified on 1.0.98.

## Google Antigravity

- Detect: `/Applications/Antigravity.app` and `~/.gemini/antigravity` [O]. CLI: `~/.local/bin/agy`, `%LOCALAPPDATA%\agy\bin\agy.exe`, data in `~/.gemini/antigravity-cli` [3P]. App paths on Windows/Linux: not found.
- Account: only the CLI statusline JSON documents `email`, with `plan_tier`, `conversation_id` and `context_window.current_usage` tokens [D] ([statusline](https://antigravity.google/docs/cli/statusline/)). Sometimes absent [3P]. Credentials are in the Keychain (service `gemini`) [3P]; do not read.
- Login change: `agy logout`, `/logout`; `agy login --status` returns only signed in or not [D/3P] ([sign-in](https://antigravity.google/docs/install/)). No email without the statusline.
- Usage: hooks in `~/.gemini/config/hooks.json` give `conversationId`, `transcriptPath`, `modelName`, `lastUserInput`, `cwd`, no account or tokens [D] ([hooks](https://antigravity.google/docs/hooks/)). `brain/<id>/.system_generated/logs/transcript.jsonl` reportedly has per-call tokens; schema undocumented [3P] ([report](https://github.com/mazzzystar/ccclub/issues/29)). No official OTel export found ([request](https://github.com/google-antigravity/antigravity-cli/issues/366)).
- Proof: statusline runs on state changes, debounced 300 ms, with no request ID [D]. Pairing it with a transcript row is time-based. The app has only an internal local-server endpoint [3P].

## OpenCode

- Detect: `~/.opencode/bin/opencode`, `~/.config/opencode`, `~/.local/share/opencode` [O]. Windows/Linux: not verified.
- Account: `auth.json` in the data directory holds, per provider, `key`, or `access`/`refresh`/`expires` with optional opaque `accountId` [S] ([auth](https://github.com/anomalyco/opencode/blob/v1.3.17/packages/opencode/src/auth/index.ts)). No email or login is stored; reading it means reading tokens.
- Usage: plugin `event` hook; assistant message has `id`, `sessionID`, `providerID`, `modelID`, `tokens`, `cost`, `time`, `path.cwd`, `error` [S] ([schema](https://github.com/anomalyco/opencode/blob/v1.3.17/packages/opencode/src/session/message-v2.ts)). Experimental OTel tags `userId` = configured `username`, not a provider account [S] ([llm.ts](https://github.com/anomalyco/opencode/blob/v1.3.17/packages/opencode/src/session/llm.ts)).
- Proof: `chat.headers` runs per request but receives no account [S] ([plugin types](https://github.com/anomalyco/opencode/blob/v1.3.17/packages/plugin/src/index.ts)).

## Kimi Code

- Detect: `~/.kimi-code/bin/kimi` [O]; data root `~/.kimi-code` or `KIMI_CODE_HOME` [D] ([paths](https://moonshotai.github.io/kimi-code/en/configuration/data-locations)). Legacy `kimi-cli` uses `~/.kimi` [D].
- Account: no status command in `--help` [O]. `/me` returns `user_id`, `nickname`, optional `email`, needing the OAuth token [S, main branch] ([userinfo](https://github.com/MoonshotAI/kimi-code/blob/main/packages/account/src/managed-userinfo.ts)). The local server exposes it at `/api/v1/oauth/userinfo` [D] ([server API](https://www.kimi.com/code/docs/en/kimi-code-cli/reference/server-api.html)); presence in 0.27.0: not verified. Phone sign-ins have no email [3P]; nicknames are not unique [I]. API-key providers have no email or username.
- Login change: `credentials/<name>.json` holds tokens [D]; watch modification time only.
- Usage: `sessions/<workspace>/<session>/agents/<agent>/wire.jsonl`, record `usage.record` with `model`, `usage`, `usageScope`, no account and no request ID [S 0.27.0] ([usage](https://github.com/MoonshotAI/kimi-code/blob/%40moonshot-ai%2Fkimi-code%400.27.0/packages/agent-core/src/agent/usage/index.ts)). Hooks in `config.toml` carry `session_id`, `cwd`, no account [D]; `Stop` with `usage` is in current docs [D] ([hooks](https://moonshotai.github.io/kimi-code/en/customization/hooks)), not in 0.27.0 docs.

## Z.ai (GLM)

- There is no email or username: clients authenticate with an API key [D] ([Claude Code](https://docs.z.ai/scenario-example/develop-tools/claude), [OpenCode](https://docs.z.ai/scenario-example/develop-tools/opencode)). An official account endpoint: not found. Quota endpoints are undocumented [3P].
- Detect: no own install. Claude Code with `env.ANTHROPIC_BASE_URL = https://api.z.ai/api/anthropic` and `ANTHROPIC_AUTH_TOKEN` in `~/.claude/settings.json` [D]; OpenCode provider "Z.AI" or "Z.AI Coding Plan" [D]. Both files hold the key, and shell variables are invisible to the Background process.
- Under the contract (`account` is a login identity, never a key) `zai` cannot be registered. Keep GLM traffic out of other accounts (see Claude risk above).

## Build order

1. Copilot, VS Code first: same OTLP receiver, identity travels with the telemetry. Setup must also turn on `captureContent` only with consent.
2. Copilot CLI, if the live test shows `user.name`.

## Needs the user's live login

- Claude: is `user.email` present with `ANTHROPIC_BASE_URL` plus a token while an OAuth login exists; does `claude auth logout` emit the event.
- Claude and Codex: which email an open session reports after switching accounts.
- Copilot: whether 1.0.98 (or an update) and VS Code 1.140+ emit `user.name`, on which spans, and after `/user switch`; whether an organisation policy blocks identity capture.
- Antigravity: statusline `email` presence and transcript fields (needs `agy` installed).
- Kimi: whether the account has an email.

# AI Usage Tracker Implementation Plan

**Goal:** Record AI usage of registered office accounts without touching the path between tool and provider.

**Architecture:** Claude Code and Codex export OTLP telemetry to a loopback Background process. It filters by registered email, enriches from session files, queues in SQLite and posts to the Cloud. Desktop installs Background and shows exactly what was sent.

**Tech stack:** Background and Desktop in Blood 0.0.28 (pinned). Cloud in Rust with Postgres 17.

**Spec:** [PRD](../../ai-usage-tracker-prd.md). **Wire format:** [contract.md](contract.md).

## Global constraints

- Work only inside `tracker/`. No git commands. No code comments.
- **Only the build agent compiles or tests.** Writers never run `cargo` or `blood`.
- Every compile goes through `scripts/build.sh`: one at a time, two jobs, refuses to start when free memory is under 20%, deletes build output at the end.
- Never pull or build a Docker image. Tests use the existing `postgres:17-alpine` with `--pull=never`.
- Unregistered data never reaches disk, logs or the network. When unsure, drop it.
- Logs never contain prompts, paths, project names, rejected emails or keys.
- Never change `~/.claude` or `~/.codex` during development. Tests use fake home directories inside `tracker/`.

## Layout

```text
tracker/
  docs/              contract.md (shared by both sides), plan.md
  scripts/build.sh   the only way to build either side
  cloud/
    server/          Rust service
    web/             React admin site
    docs/            admin API, screenshots
    start.sh         runs the cloud locally
  desktop/
    app/             Blood package: core, setup, background, desktop
    docs/            interfaces, findings, screenshots
    spike/           proofs and the end-to-end harness
    package.sh       builds the macOS app
  .toolchain/   Blood toolchain
  .cache/       Cargo registry
```

## Tasks

### Task 1: Build gate and Blood proof (build agent)

- [ ] Write `scripts/build.sh` with the rules above.
- [ ] Install Blood 0.0.28 into `.toolchain/`, checksum verified, leaving the home directory untouched.
- [ ] Prove on this Mac: a program with a passing test, a loopback HTTP server that receives a POST, SQLite write and read, an HTTPS GET through `tls.awslc`, a window from `ui.app`.
- [ ] Record working manifests, commands, peak memory and failures in `docs/findings.md`.

**Gate:** if a proof fails, stop the Blood tasks and report to Dimas.

### Task 2: Telemetry proof (research agent)

- [ ] Capture real OTLP JSON from the installed Claude Code and Codex, one tiny prompt each, with one-off settings only.
- [ ] Record in `docs/findings.md`: where the email is, request and session IDs, token fields, temporality, and whether session files join by exact ID.
- [ ] Save anonymised fixtures in `client/fixtures/`.

**Gate:** a tool without a per-request email is not built. Switching accounts in an open session needs Dimas and stays open until he runs it.

### Task 2b: Other tools (research agent)

- [ ] For Copilot, Antigravity, OpenCode, Kimi and Z.ai: how to detect the install and the signed-in account, how to notice a login change, and where per-request usage comes from. Record in `docs/findings-tools.md`.

**Gate:** same as Task 2. A tool that cannot tie a request to an account is listed as unsupported.

### Task 3: Cloud (writer)

Registrations are pairs of tool and account.


- [ ] `/v1/config` and `/v1/events` exactly as in the contract.
- [ ] Admin login; manage emails, users, teams and keys. Keys are shown once and stored as SHA-256.
- [ ] Reports per account and per user per day, session detail, last-seen per key, CSV export.
- [ ] Deactivate an email; delete an email with all its data after confirmation.
- [ ] Delete content after 7 days, keep numbers. Audit admin changes and every view of chat content.
- [ ] Tests: two keys on one email stay separate, duplicate event, unregistered email, event before registration, revoked key, email deletion, content expiry, no request content in errors.

## Account rules (from findings-telemetry.md)

The email in telemetry is a label, not proof. Claude Code relabels an open session after a switch, and Codex keeps the old label. A request is recorded only when all of these hold:

1. Telemetry carries an account, and `tool` + account is registered.
2. That account equals the login Background currently sees for the same profile. A profile is one tool config directory.
3. No login change was seen from the start of the request until 5 seconds after it ended. An unknown duration counts as "since the prompt started".
4. Codex only: Background saw the session start, and no login change happened since. After a change, open Codex sessions are dropped until a new session starts.
5. The request succeeded, or failed with a `request_id`. Failures without one are dropped, because Claude Code labels them even when logged out.

6. Claude Code only: the model name starts with `claude-`. Claude Code pointed at another provider such as Z.ai may still carry the Claude email.

Tool support (from findings-tools.md): build Claude Code and Codex first, then Copilot in VS Code 1.140 or newer. Copilot CLI, Antigravity, OpenCode, Kimi and Z.ai are detected and shown as "belum didukung", and nothing from them is recorded. The cloud admin page marks them the same way and does not offer them for registration.

Each profile gets its own receiver token, so telemetry is tied to a profile without guessing. A profile may live outside the default folder through `CLAUDE_CONFIG_DIR` or `CODEX_HOME`.

Background may read only the account name from a login file. It never keeps, logs or sends anything else from that file.

Codex has no exact request ID. Its `request_id` is the event timestamp, project data joins by session or turn, and chat text is attached per turn to the last request of that turn. Token counts are never used to match.

### Task 4: Client core (writer, after 1 and 2)

- [ ] OTLP decoding, email filter, clean-session tracking, exact-ID session file lookup, credential masking, event IDs, SQLite queue and sent history.
- [ ] Tests for PRD section 13 privacy cases 1 to 7 on the fixtures.

### Task 5: Background (writer, after 4)

- [ ] Loopback receiver with token, 5-minute config refresh, 24-hour config expiry, sending with retry, 7-day queue limit, stop on `401`.

### Task 6: Desktop (writer, after 5)

- [ ] Setup, consent, status, Data Terkirim, Lepas. Setup verifies the key first, then detects installed tools and their signed-in accounts and matches them with the registrations. Login changes update the status by themselves. Unregistered accounts are shown on screen only. LaunchAgent for auto-start. Config backup, and refusal when other telemetry settings exist.

### Task 7: End to end (build agent)

- [ ] Run Cloud and Background together with a fake home and fixtures. Compare Data Terkirim with the rows in Cloud. Repeat with Cloud down, then slow.
- [ ] Delete build output and report what could not be tested.

## Review focus

1. Account switched while a request is running: that request is dropped unless its own email is certain.
2. Session file missing, partial or in a new format: numbers are still sent, the rest is `null`.
3. Two tools running with different accounts at once: no mixing.
4. Laptop asleep for days: expired config records nothing until refreshed.
5. Existing telemetry settings: Setup refuses and changes nothing.

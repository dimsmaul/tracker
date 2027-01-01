# Client setup API (`tracker.setup`, `client/setup/`)

Call from other namespaces as `tracker.setup.<name>`. Inputs come from `std.sys.Env`: `HOME`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and telemetry variables. Tests fake them with `std.sys.Env.Test`.

## Data

```blood
pub struct ToolLogin { tool: str, dir: str, supported: bool, state: str, account: Option<str>, quota: Option<tracker.core.QuotaReading>, desktop: bool }
pub struct ClaudeAccount { id: str, email: str }

@derive(std.Json) pub struct Profile { tool: str, dir: str, token: str }
@derive(std.Json) pub struct Settings { cloud_url: str, port: u16, desktop_token: str, profiles: Vec<Profile> }

pub struct InstallResult { tool: str, dir: str, ok: bool, message: str }
```

## Functions

```blood
pub fn settings_dir() -> str needs { std.sys.Env }

pub fn scan_tools() -> Vec<ToolLogin> needs { std.sys.Env, std.sys.Fs }
pub fn read_login(tool: str, dir: str) -> ToolLogin needs { std.sys.Env, std.sys.Fs }

pub fn claude_accounts(dirs: Vec<str>) -> Vec<ClaudeAccount> needs { std.sys.Env, std.sys.Fs }

pub fn load_settings() -> Settings needs { std.sys.Env, std.sys.Fs } fails { std.sys.IoError, std.Malformed }
pub fn save_settings(s: Settings) needs { std.sys.Env, std.sys.Fs, std.sys.Random } fails { std.sys.IoError, std.os.Errno }

pub fn load_key() -> str needs { ui.desktop.CredentialHost } fails { ui.desktop.CredentialError, std.Malformed }
pub fn save_key(key: str) needs { ui.desktop.CredentialHost } fails { ui.desktop.CredentialError }
pub fn delete_key() needs { ui.desktop.CredentialHost } fails { ui.desktop.CredentialError }

pub fn find_conflict(tool: str, dir: str) -> Option<str> needs { std.sys.Env, std.sys.Fs }

pub fn install(cloud_url: str, key: str, profiles: Vec<ToolLogin>) -> Vec<InstallResult> needs { std.sys.Env, std.sys.Fs, std.sys.Random, ui.desktop.CredentialHost, Launchd }
pub fn uninstall() -> Vec<str> needs { std.sys.Env, std.sys.Fs, std.sys.Random, ui.desktop.CredentialHost, Launchd }
```

- `scan_tools` adds a `claude_code` entry with `desktop: true` when the Claude desktop app has an account. Its `dir` is `~/.claude`, which that app shares with the CLI. Only `lastKnownAccountUuid` is read from the app's `config.json`. `account` is present only when a `.claude.json` on the laptop has the same account ID.
- `claude_accounts` reads the account ID and email from `~/.claude.json` and from `.claude.json` in each given folder.
- `load_settings` fails with `IoError` kind `.NotFound` before setup.
- `delete_key` succeeds when there is no key.
- `find_conflict` returns a setting name, never its value. An unreadable or invalid config file is also reported.
- `install` takes the consented entries from `scan_tools`. One result per entry. `message` is empty when `ok`. A refused profile is not changed. Any other failure undoes the whole run. A profile installed earlier and left out of `profiles` has our settings removed.
- `uninstall` returns one line per failure; empty means everything was removed.

## Launchd

```blood
pub service Launchd {
    fn binary() -> str;
    fn start(plist: str) -> bool;
    fn stop() -> bool;
}
pub layer Launchd.Live: Launchd needs { std.sys.Process, std.sys.Clock }
pub layer Systemd: Launchd needs { std.sys.Process }
pub layer KeyFile: ui.desktop.CredentialHost needs { std.sys.Env, std.sys.Fs, std.sys.Random }
```

`binary` is the `tracker-background` file next to the running program. `Launchd` has no default layer: Desktop's `main` writes

```blood
provide { ui.desktop.KeychainSys } {
    provide { ui.desktop.CredentialHost.Live, tracker.setup.Launchd.Live } { .. }
}
```

On Linux, `main` provides `tracker.setup.KeyFile` and `tracker.setup.Systemd` instead. The service file is `~/.config/systemd/user/ai-usage-tracker.service`.

Background only needs `CredentialHost` (for `load_key`), not `Launchd`.

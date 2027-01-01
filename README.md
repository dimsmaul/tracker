<img src="desktop/icon/icon.svg" alt="AI Usage Tracker logo" width="96">

# AI Usage Tracker

Records how a team uses its registered Claude Code and Codex accounts: tokens, estimated cost, quota, sessions and projects, per person and per account.

It is not a proxy. Requests still go straight from the laptop to the AI provider. The tools report usage through their own OpenTelemetry export to a small program on the same laptop, and that program sends the result to your server.

![Admin dashboard with sample data](cloud/docs/screens/dashboard-desktop.png)

## Parts

| Part | What it does | Built with |
|---|---|---|
| Cloud | Stores usage, serves the admin site | Rust, Postgres 17, React 19 with MUI 7 |
| Background | Runs on each laptop, filters and sends usage | [Blood](https://github.com/anomalyco/blood) 0.0.29 |
| Desktop | Installs Background and shows the employee what was sent | Blood 0.0.29 |

```mermaid
flowchart LR
  tool["Claude Code / Codex"] -->|requests| provider["AI provider"]
  tool -->|usage, on this laptop| background["Background"]
  background -->|registered accounts only| cloud["Cloud"]
  cloud --> admin["Admin site"]
  background --> desktop["Desktop"]
```

## What is recorded

- Only accounts an admin has registered. Usage from any other account is dropped on the laptop, and is never stored or sent. If a session switches accounts, only the requests made with a registered account are sent.
- For each request: model, tokens, duration, project name and path, branch, and masked prompt and response text. A value the tool does not report is shown as not available.
- Estimated cost, for Claude Code only. Codex does not report a cost per request.
- For each account: the latest quota reading, with the percentage used and the reset time.
- The Cloud deletes prompt and response text after 7 days and keeps the numbers.
- The Desktop app shows the employee every record that was sent.

![Desktop app with sample data](desktop/docs/screens/usage-1300.png)

## Platforms

| Platform | State |
|---|---|
| Cloud image, amd64 and arm64 | Built on release |
| macOS 15+, Apple Silicon | Supported |
| Linux x86-64, Ubuntu 24.04+ or another distribution with `.deb` packages, glibc 2.39+ and systemd | Supported. Needs a Vulkan driver. The key is kept in a file only the user can read, not in a system keyring |
| Windows x86-64 | Experimental. The code compiles, but setup, autostart and key storage exist only for macOS and Linux, so the app cannot track yet |
| Android | No app yet. The release job skips it until `android/build.sh` exists |

## Run the Cloud

You need a Postgres 17 database and a reverse proxy that terminates HTTPS. The admin login does not work over plain HTTP unless `COOKIE_INSECURE=1` is set, which is for local tests only.

Create the admin password hash:

```sh
echo 'your-password' | docker run --rm -i ghcr.io/dimsmaul/tracker-cloud:latest hash-password
```

Put the settings in `cloud.env`:

```sh
DATABASE_URL=postgres://user:pass@db-host:5432/tracker
ADMIN_USER=admin
ADMIN_PASSWORD_HASH=<the hash>
TRUST_PROXY=1
```

Start it, and point the proxy at port 8080:

```sh
docker run -d --name tracker-cloud --restart unless-stopped \
  --env-file cloud.env -p 127.0.0.1:8080:8080 \
  ghcr.io/dimsmaul/tracker-cloud:latest
```

Tables are created on first start. Set `TRUST_PROXY=1` only behind a proxy that fills `X-Forwarded-For`.

## Set up a laptop

1. In the admin site, register the account's email under **AI accounts**.
2. Under **People & laptops**, add the person and create a key for the laptop. The key is shown once.
3. On the laptop, download the app from [Releases](https://github.com/dimsmaul/tracker/releases) and install it:
   - macOS: open the `.dmg` and drag the app to Applications. The app is not notarized by Apple. If macOS blocks it, allow it in System Settings, Privacy & Security.
   - Linux: in the download folder, run `sudo apt install ./ai-usage-tracker-*-linux-amd64.deb`.
4. Open the app, enter the server address and the key, and turn on tracking.
5. Restart open Claude Code and Codex sessions. Sessions that were already running are not recorded.

## Development

| Task | Command | Where |
|---|---|---|
| Cloud tests | `DATABASE_URL_TEST=postgres://... cargo test` | `cloud/server` |
| Admin site | `npm ci`, then `npm run dev` | `cloud/web` |
| Admin site checks | `npm run lint`, `npm run fm:check`, `npm test`, `npm run build` | `cloud/web` |
| Desktop tests | `scripts/build.sh desktop blood test` | repository root |
| macOS app | `desktop/package.sh` | repository root |
| Linux package, on Linux | `desktop/package-linux.sh "$PWD/tracker.deb"` | repository root |

The admin site needs Node 22.12 or newer. Its dev server runs on port 8081 and sends `/api` to `http://127.0.0.1:8090`, so start the Cloud server with `BIND_ADDR=127.0.0.1:8090` and `COOKIE_INSECURE=1`.

Desktop builds need Blood 0.0.29 in `.toolchain/`. `scripts/build.sh` and `desktop/package.sh` run only on macOS with Apple Silicon. The Linux build needs Clang 19 and the libraries listed in the `linux` job of the [release workflow](.github/workflows/release.yml). Use Blood's [`install.sh`](https://github.com/anomalyco/blood/blob/v0.0.29/tools/install/install.sh):

```sh
sh install.sh --version 0.0.29 --root "$PWD/.toolchain"
```

More detail: [wire contract](docs/contract.md), [Cloud server](cloud/server/README.md), [admin API](cloud/docs/admin-api.md), [admin site layout and conventions](cloud/web/CLAUDE.md), [desktop interfaces](desktop/docs/client-interfaces.md).

## Release

Nothing is built on a normal push. Pushing a tag that starts with `v` runs [the release workflow](.github/workflows/release.yml):

```sh
git tag v0.1.0
git push origin v0.1.0
```

Publishing a release with a new tag on GitHub does the same. The workflow runs the tests, pushes `ghcr.io/dimsmaul/tracker-cloud` tagged with the version and `latest`, and attaches the app files with `SHA256SUMS.txt` to the release. A failed Windows or Android build does not block the release.

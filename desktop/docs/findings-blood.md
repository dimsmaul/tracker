# Blood 0.0.28 findings (macos-arm64, M1 Pro 16 GB, Apple clang 17)

All proofs passed with real runs. Sources are in `desktop/spike/a`..`desktop/spike/g`; they are the best reference.

- (a) `blood new` + test: pass. (b) loopback POST, JSON field + header: pass (bad JSON gives 422). (c) `sql.sqlite` write, reopen, read: pass.
- (d) HTTPS GET example.com with AWS-LC TLS + HMAC: pass. (e) window with field + button, PNG + real window: pass.
- (f) file, child process, Keychain set/get/delete (test entry removed): pass.
- (g) extra: whole client manifest, 2 binaries, tests, server + periodic POST + SQLite in one process: pass.
## Commands (from `tracker/`)
```sh
scripts/build.sh spike sh -c 'cd g && blood pkg lock && blood test && blood check && blood lint'
scripts/build.sh desktop blood build <pkg>.background.main -o build/background
scripts/build.sh clean desktop
blood guide language|std|packages|ffi|ui|concurrency|testing
blood map --sig 'std.sys.*'
blood show --docs http.serve
```
- Docs offline: `.toolchain/default/share/{guide,skill}`; `skill/pkg.sig` and `skill/std.sig` list every signature (grep them).
- `build.sh` sets `HOME=.cache/home/<component>` for desktop/spike; the built program sees that HOME too. Keychain needs the real one: `HOME=/Users/<user> ./bin`.
- Package sources and caches live under that HOME; `clean` removes them, so the next build downloads packages from GitHub again.
- `clean` deletes any directory named `target`, `.blood`, `build` (not under `fixtures`) and Mach-O files. Never put sources in such a directory.
- `blood pkg add <name>` changes nothing until grants are approved; it prints the exact `Dep` and `Grant` lines.
- Second build at the same time fails with exit 75; under 20% free memory exit 69.
## Peak memory and time per build (sampled tree RSS)
test+build a 0.6 GB 4 s | http server 0.7 GB 4 s | sqlite 1.5 GB 23 s (first) | tls 0.6 GB 5-9 s | ui 0.75 GB 16 s | keychain 0.3 GB 4 s | full client manifest: lock+test+2 binaries 0.6 GB 22 s, `blood test` 1.5 GB 19 s, server probe 1.6 GB 34 s (incl. 8 s run). Lowest free memory seen: 28%.
## Working package.blood (all client dependencies; spike/g)
```blood
Package {
    name: "g"
    version: "0.1.0"
    entry: "g.background.main"
    deps: [
        Dep { name: "http", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
        Dep { name: "http.tls", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
        Dep { name: "tls", source: .Blood, caps: [.Fs] }
        Dep { name: "tls.awslc", source: .Blood, caps: [.Fs, .Random], allow_ffi: true }
        Dep { name: "crypto", source: .Blood }
        Dep { name: "crypto.awslc", source: .Blood, allow_ffi: true }
        Dep { name: "sql", source: .Blood, caps: [.Clock] }
        Dep { name: "sql.sqlite", source: .Blood, caps: [.Clock, .Fs, .Random, .Stdio] }
        Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] }
        Dep { name: "ui.app", source: .Blood, allow_ffi: true }
        Dep { name: "ui.desktop", source: .Blood, allow_ffi: true }
    ]
    grants: [
        Grant { via: ["http", "schedule"], source: .Blood, caps: [.Clock] }
        Grant { via: ["http", "tls.io"], source: .Blood, caps: [.Fs, .Net] }
        Grant { via: ["sql.sqlite", "bsqlite"], source: .Blood, caps: [.Clock, .Fs, .Random, .Stdio] }
    ]
}
```
A direct dependency must not also appear in `grants`. Layout: `core/x.blood` has `namespace g.core`, `background/main.blood` has `namespace g.background` and its own `pub fn main`; tests are sibling `*_tests.blood`. From `g.background` the spike did not call into `g.core` (unverified).
## Excerpts
Test, JSON (unknown fields ignored, missing `Option` is `.None`, `.None` encodes as `null`):
```blood
@derive(std.Json)
pub struct Event { pub user: str }

test "decode" {
    let e = std.json.decode<Event>(r#"{"user":"a","extra":1}"#)?
    assert e.user == "a"
}
```
Server (binds 127.0.0.1). State comes from the layer's `needs`; every service an operation uses goes on the header:
```blood
layer Api: http.App needs { sql.Db, std.sys.Stdio } {
    fn routes(mut b: http.RouterBuilder) fails { http.RouteConflict } { b.add(.Post, "/v1/logs", 1)? }
    fn handle(mut req: http.Request) -> http.Response {
        if req.route_id() != 1 { return http.Response.text(404, "not found") }
        let source = req.header("x-source") ?? "none"
        match try req.json<Event>() {
            .Ok(e) => http.Response.json(200, e)
            .Err(err) => err.answer
        }
    }
}
```
Raw body: `std.text.from_utf8_slice(req.body_bytes()) catch { std.Malformed { .. } => return ... }`.

SQLite, HTTPS client, concurrency (Background shape; `main` in spike/g):
```blood
@derive(sql.Row)
struct Item { id: i64 body: str }

provide { std.tasks.PoolTasks } {
    provide { sql.sqlite.Open("bg.db", sql.sqlite.OpenOptions {}) } {
        sql.exec_script("CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY, body TEXT NOT NULL)")?
        provide { tls.awslc.Sys } {
            provide { tls.awslc.Live, http.tls.Live, http.DnsLookup } {
                scope {
                    let server = fork {
                        provide { Api } { http.serve(18432) catch { _ => std.sys.Stdio.eprintln("stopped") } }
                    }
                    std.tasks.sleep(std.time.seconds(1)) catch { _ => () }
                    server.cancel()
                }
            }
        }
    }
}

let rows = sql.query_as<Item>("SELECT id, body FROM queue ORDER BY id LIMIT 20", [])?
let n = sql.exec("DELETE FROM queue WHERE id = ?", [.Int(row.id)])?
let req = http.ClientRequest.post(url).with_header("authorization", "Bearer x")?.with_json_body(body.clone())
let text = http.get_text(req, http.StreamConfig { allow_http: true, allow_private_ips: true })?
```
Field declarations go one per line. The two `StreamConfig` flags are only for local `http://`; use `http.StreamConfig {}` for the real Cloud. `get_text` returns the body; status handling and timeouts were not tested (`http.Client` returns `ClientResponse.status`).

`main` for HTTPS lists `std.sys.{Net,Poll,Clock,Random,TlsRoots,Dns}` in `needs`. `extern service`s (`tls.awslc.Sys`, `crypto.awslc.Sys`, `ui.desktop.KeychainSys`) and their `.Live` layers can only be provided in `main` or a test body; helpers declare `needs { ui.desktop.CredentialHost }`.

UI (spike/e, full file): `ui.app.Runner` with `shell`, `draw`, `update`.
```blood
fn draw(_id: u8, s: State, mut v: ui.View<Msg>) {
    v.col("root", ui.Box { gap: 8.0, pad: ui.Insets.all(16.0) }) { mut v =>
        v.field("email", "Registered email", s.email, ui.FieldSpec {}, { move value => Msg.Edited(value) })
        v.button("save", "Save", Msg.Save)
    }
}
provide { ui.WindowHost } {
    let r = ui.app.Runner.open<u8, Msg>()
    defer r.close()
    while r.next(mut state, shell, draw, update) {}
}
```
`shell` calls `sh.window(0, title, w, h)` and may `sh.every("name", std.time.seconds(3), Msg.X)`; `cmds.quit()` in `update` exits. Headless: `Runner.open_headless`, call `next` twice, then `r.with_window(0) { w => ok = w.screenshot("x.png") }`.

Files, process, Keychain:
```blood
std.sys.write_text("note.txt", "x")?
let back = std.sys.Fs.read_text("note.txt")?
let cmd = std.sys.command("/bin/cat")
cmd.args.push("note.txt")
let out = std.sys.Process.run(cmd)?
ui.desktop.CredentialHost.set(service, account, std.bytes.of_str(secret))?
let got = std.text.from_utf8(ui.desktop.CredentialHost.get(service, account)?)?
ui.desktop.CredentialHost.delete(service, account)?
```
## Mistakes made and fixes
- `std.time.Duration.from_secs(3)` does not exist: `std.time.seconds(3)`.
- `value => expr` closure: braces required, `{ value => .. }`; a `(move T)` callback needs `{ move value => .. }`.
- `a ?? "" == "v"`: `??` binds looser than `==`; write `(a ?? "") == "v"`.
- `"""text"""` must start on the next line; for inline JSON use `r#"..."#`.
- `catch { sql.Error => .. }` on an enum error is rejected: use `_ =>`. Struct errors: `std.sys.IoError { .. } =>`.
- `try f()` needs exactly one failure type; otherwise `catch`.
- A `fork` handle is linear: no `?`/`fail` between `fork` and `cancel()`/`join()`; wrap fallible work in a helper that returns `Option`.
- `std.os.args()` excludes the program name.
- `dbg` is stripped by `blood build`; use `std.sys.Stdio.eprintln`.
- A bare `ld: warning: ignoring duplicate libraries: '-lpthread'` is harmless.
- Packages reject symlinked sources; to build one module alone, `cp -R` it into the spike before each build.
- A `test` must `provide` real services itself: `std.sys.SystemFs`, `SystemProcess`, `SystemEnv`. `sql.sqlite.Memory`/`Open` also need `std.sys.Clock.Test, std.sys.Random.Fixed` in the same `provide`.
- `sql.sqlite` is a Blood reimplementation: unknown pragmas (e.g. `secure_delete`) fail; deleted bytes stay in the file until `VACUUM`. There is no `Fs.chmod`; core runs `/bin/chmod`.
- `if !with_mutex(x) { s => .. } {` is a parse error; bind the result with `let` first.
- `with_mutex(s) { s => f(s)? } catch {..}` is rejected ("needs a call that can fail"); write `try { with_mutex(..) { .. } } catch {..}`.
- `[a, b]` bound with `let` is an array, not `Vec`; take `[T]` parameters.
- A `catch` arm on an enum error needs the full path: `ui.desktop.CredentialError.NotFound`.
- `.None` as an `if` branch value may need `Option<str>.None`.
- `?` while holding a linear `Shared` is rejected; `defer std.sync.Shared.release_mutex(move s)`.
- `tls.awslc.Live` and `std.tasks.PoolTasks` can only be provided in `main` or a test; helpers `needs` the service (`tls.Tls`, `std.tasks.Tasks`).
- Checked at run time: `http.Config { max_body }` answers 413; `http.Client` does not follow redirects and gives up after 30 s without response headers.
- Function names are unique per namespace across test files too (`count` in a test file blocks `count` in `store`).
- A `move` argument cannot be declared `mut`; rebind with `let s = state`.
- UI: there is no system appearance API; the Desktop runs `defaults read -g AppleInterfaceStyle`. Changing `WindowSpec.theme` in `shell` updates an open window.
## Not tested
Universal/signed app bundle, launchd autostart, notifications, tray/menu bar, clicking or typing in the window, TLS failure cases, running for hours. TLS and crypto packages are unaudited per upstream.

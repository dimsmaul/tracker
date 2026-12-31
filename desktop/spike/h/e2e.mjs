import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import crypto from "node:crypto";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const FIX = path.join(HERE, "fixtures");
const BIN = path.join(HERE, "build", "harness");
const RUN = path.join(HERE, "run", String(Date.now()));
const KEY = "test-cloud-key-0123456789";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const token = () => crypto.randomBytes(32).toString("hex");

const out = (...a) => console.log(...a);
let failures = 0;
const check = (ok, what) => {
  out(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures += 1;
};

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function cloud() {
  const c = {
    port: await freePort(),
    log: [],
    delayMs: 0,
    config: 200,
    events: 200,
    poison: null,
    redirect: null,
    ids: new Map(),
    server: null,
    logFile: null,
  };
  c.open = () =>
    new Promise((resolve) => {
      c.server = http.createServer((req, res) => {
        const chunks = [];
        req.on("data", (d) => chunks.push(d));
        req.on("end", async () => {
          const body = Buffer.concat(chunks).toString();
          const entry = { at: Date.now(), method: req.method, url: req.url, auth: req.headers.authorization, body, status: 0 };
          c.log.push(entry);
          if (c.logFile) fs.appendFileSync(c.logFile, JSON.stringify({ ...entry, headers: req.headers }) + "\n" + body + "\n");
          if (c.delayMs) await sleep(c.delayMs);
          const send = (status, value, headers = {}) => {
            entry.status = status;
            res.writeHead(status, { "content-type": "application/json", connection: "close", ...headers });
            res.end(value === null ? "" : JSON.stringify(value));
          };
          if (c.redirect) return send(c.redirect.status, null, { location: c.redirect.to + req.url });
          if (req.url === "/v1/config") {
            if (c.config !== 200) return send(c.config, { error: "no" });
            const at = "2026-01-01T00:00:00Z";
            return send(200, {
              user: "Rafi",
              key_name: "Rafi - test",
              accounts: ["claude_code", "codex"].map((tool) => ({ tool, account: "ai@kantor.example", registered_at: at })),
            });
          }
          if (c.events !== 200) return send(c.events, { error: "no" });
          if (c.poison && body.includes(c.poison.marker)) return send(c.poison.status, { error: "bad" });
          const events = JSON.parse(body).events;
          const results = events.map((e) => {
            const n = c.ids.get(e.id) ?? 0;
            c.ids.set(e.id, n + 1);
            return { id: e.id, status: n ? "duplicate" : "accepted" };
          });
          send(200, { results });
        });
      });
      c.server.listen(c.port, "127.0.0.1", resolve);
    });
  c.close = () =>
    new Promise((resolve) => {
      c.server.closeAllConnections();
      c.server.close(() => resolve());
    });
  c.posts = () => c.log.filter((e) => e.url === "/v1/events");
  await c.open();
  return c;
}

const jwt = (email) => "e30." + Buffer.from(JSON.stringify({ email })).toString("base64url") + ".c2ln";

function claudeProfile(dir, email) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: email } }));
  return { tool: "claude_code", dir, token: token() };
}

function codexProfile(dir, email) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "auth.json"), JSON.stringify({ auth_mode: "chatgpt", OPENAI_API_KEY: null, tokens: { id_token: jwt(email), access_token: "x" } }));
  return { tool: "codex", dir, token: token() };
}

async function world(name, c, build) {
  const home = path.join(RUN, name);
  const support = path.join(home, "Library", "Application Support", "AI Usage Tracker");
  fs.mkdirSync(support, { recursive: true, mode: 0o700 });
  const w = { name, home, support, port: await freePort(), desktop: token(), cloud: c, child: null, logs: path.join(RUN, `${name}.out`), errs: path.join(RUN, `${name}.err`) };
  w.profiles = build
    ? build(home)
    : [claudeProfile(path.join(home, ".claude"), "ai@kantor.example"), codexProfile(path.join(home, ".codex"), "ai@kantor.example")];
  const settings = { cloud_url: `http://127.0.0.1:${c.port}`, port: w.port, desktop_token: w.desktop, profiles: w.profiles };
  fs.writeFileSync(path.join(support, "settings.json"), JSON.stringify(settings), { mode: 0o600 });
  c.logFile = path.join(RUN, `${name}.cloud.log`);
  return w;
}

function launch(w, suffix = "") {
  const stdout = fs.openSync(w.logs + suffix, "a");
  const stderr = fs.openSync(w.errs + suffix, "a");
  const child = spawn(BIN, [], { env: { HOME: w.home, PATH: "/usr/bin:/bin", TRACKER_TEST_KEY: KEY }, stdio: ["ignore", stdout, stderr] });
  child.done = new Promise((r) => child.on("exit", (code, signal) => r({ code, signal })));
  return child;
}

async function start(w) {
  w.child = launch(w);
  for (let i = 0; i < 100; i++) {
    try {
      const s = await status(w);
      if (s.config_refreshed_at || w.cloud.config !== 200 || w.cloud.delayMs || w.cloud.redirect) return;
    } catch {}
    await sleep(100);
  }
  throw new Error("background did not come up: " + fs.readFileSync(w.errs, "utf8"));
}

async function stop(w) {
  if (w.child && w.child.exitCode === null) {
    w.child.kill("SIGTERM");
    await w.child.done;
  }
}

async function call(w, method, url, tok, body) {
  const t0 = performance.now();
  const res = await fetch(`http://127.0.0.1:${w.port}${url}`, { method, headers: { "x-tracker-token": tok, "content-type": "application/json", connection: "close" }, body });
  const text = await res.text();
  return { status: res.status, text, ms: performance.now() - t0 };
}

const status = async (w) => JSON.parse((await call(w, "GET", "/local/status", w.desktop)).text);
const sent = async (w) => JSON.parse((await call(w, "GET", "/local/sent?limit=500", w.desktop)).text).items;

async function until(what, ms, fn) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(500);
  }
  out(`timeout waiting for ${what}`);
  return null;
}

let serial = 0;
function fixture(tool, who = {}) {
  serial += 1;
  const tag = String(serial).padStart(6, "0");
  const dir = path.join(FIX, tool === "claude_code" ? "claude_code" : "codex");
  let logs = fs.readFileSync(path.join(dir, "logs.json"), "utf8");
  let session = fs.readFileSync(path.join(dir, "session.jsonl"), "utf8");
  let metrics = fs.readFileSync(path.join(dir, "metrics.json"), "utf8");
  const old = tool === "claude_code" ? "1b47eb74-9139-4e05-95e0-1eb290fabd8f" : "01a2cd04-6019-7713-9c2f-ef668ebd25bf";
  const sid = old.slice(0, -6) + tag;
  const iso = /2026-12-31T\d\d:\d\d:\d\d(\.\d+)?Z/g;
  const stamps = [...(logs + session).matchAll(iso)].map((m) => Date.parse(m[0]));
  const min = Math.min(...stamps);
  const max = Math.max(...stamps);
  const base = Date.now() - 2100;
  const map = (t) => Math.min(Date.now(), base + Math.round(((t - min) * 2000) / (max - min || 1)));
  const shift = (text) =>
    text
      .replaceAll(old, sid)
      .replace(iso, (s) => new Date(map(Date.parse(s))).toISOString())
      .replace(/"179\d{16}"/g, (s) => `"${BigInt(map(Number(BigInt(s.slice(1, -1)) / 1000000n))) * 1000000n}"`)
      .replace(/"started_at": \d{10}/g, `"started_at": ${Math.floor(base / 1000)}`)
      .replace(/req_011Cia9\w+/g, (s) => s.slice(0, -6) + tag)
      .replaceAll("ai@kantor.example", who.email ?? "ai@kantor.example")
      .replaceAll("/work/api-kantor", who.cwd ?? "/work/api-kantor")
      .replaceAll("api-kantor", who.cwd ? path.basename(who.cwd) : "api-kantor")
      .replaceAll("Read note.txt and reply with the color only", who.prompt ?? "Read note.txt and reply with the color only")
      .replaceAll("Run cat note.txt, then reply with the color only", who.prompt ?? "Run cat note.txt, then reply with the color only");
  return { tool, sid, logs: shift(logs), session: shift(session), metrics: shift(metrics) };
}

function writeSession(profileDir, f) {
  const dir = f.tool === "claude_code" ? path.join(profileDir, "projects", "p") : path.join(profileDir, "sessions", "2027", "01", "01");
  fs.mkdirSync(dir, { recursive: true });
  const name = f.tool === "claude_code" ? `${f.sid}.jsonl` : `rollout-x-${f.sid}.jsonl`;
  fs.writeFileSync(path.join(dir, name), f.session);
}

async function feed(w, profile, who = {}) {
  const f = fixture(profile.tool, who);
  writeSession(profile.dir, f);
  const r = await call(w, "POST", "/v1/logs", profile.token, f.logs);
  return { ...r, f };
}

const drained = (w, min) =>
  until("queue drain", 90000, async () => {
    const items = await sent(w);
    return items.length >= min && items.every((i) => i.status !== "queued") ? items : null;
  });
const queuedAtLeast = (w, min) =>
  until("events stored", 30000, async () => {
    const items = await sent(w);
    return items.length >= min ? items : null;
  });

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

const checks = {
  async ab() {
    const c = await cloud();
    const w = await world("ab", c);
    await start(w);
    await sleep(6000);
    const [claude, codex] = w.profiles;
    const good = await feed(w, claude);
    const good2 = await feed(w, codex);
    check(good.status === 200 && good2.status === 200, `a valid profile token /v1/logs ${good.status},${good2.status}`);
    const wrong = await call(w, "POST", "/v1/logs", token(), good.f.logs);
    const desk = await call(w, "POST", "/v1/logs", w.desktop, good.f.logs);
    const none = await call(w, "POST", "/v1/logs", "", good.f.logs);
    check(wrong.status === 401 && desk.status === 401 && none.status === 401, `a wrong=${wrong.status} desktop=${desk.status} empty=${none.status}`);
    const p1 = await call(w, "GET", "/local/status", claude.token);
    const p2 = await call(w, "GET", "/local/sent", claude.token);
    check(p1.status !== 200 && p2.status !== 200, `a /local/* with profile token status=${p1.status} sent=${p2.status}`);
    const tr = await call(w, "POST", "/v1/traces", claude.token, "{}");
    check(tr.status === 200 && tr.text === "{}", `a /v1/traces ${tr.status} ${tr.text}`);
    await sleep(1000);
    const m = fixture("claude_code");
    await sleep(100);
    const mr = await call(w, "POST", "/v1/metrics", claude.token, m.metrics);
    out(`metrics post ${mr.status}`);
    const items = await drained(w, 6);
    await sleep(8000);
    const all = await sent(w);
    const posts = c.posts();
    const bodies = posts.map((p) => p.body);
    const inCloud = all.filter((i) => bodies.some((b) => b.includes(i.body))).length;
    check(items && all.length > 0 && inCloud === all.length, `b ${all.length} local/sent items, ${inCloud} found byte for byte in ${posts.length} cloud POSTs`);
    const rebuilt = posts.every((p) => {
      const mine = all.filter((i) => p.body.includes(i.body)).sort((x, y) => x.cursor - y.cursor);
      return p.body === `{"events":[${mine.map((i) => i.body).join(",")}]}`;
    });
    check(rebuilt, "b every cloud POST equals the joined local/sent bodies");
    const events = all.map((i) => JSON.parse(i.body));
    const kinds = {};
    for (const e of events) kinds[`${e.tool}/${e.kind}`] = (kinds[`${e.tool}/${e.kind}`] ?? 0) + 1;
    out(`b kinds ${JSON.stringify(kinds)} with content: ${events.filter((e) => e.content).map((e) => e.tool)} projects: ${[...new Set(events.map((e) => e.project?.name))]}`);
    out(`b status ${JSON.stringify(await status(w))}`);
    out(`b auth header ok: ${posts.every((p) => p.auth === `Bearer ${KEY}`)}`);
    out(`b db mode ${(fs.statSync(path.join(w.support, "tracker.db")).mode & 0o777).toString(8)}`);
    const db = Buffer.concat(filesUnder(w.support).map((f) => fs.readFileSync(f))).toString("latin1");
    out(`b positive control, db holds api-kantor: ${db.includes("api-kantor")}, prompt: ${db.includes("reply with the color")}`);
    await stop(w);
    await c.close();
  },

  async c() {
    const c = await cloud();
    const priv = { email: "orang@pribadi.example", cwd: "/work/rahasia-zzz", prompt: "PROMPTRAHASIA-zzz tell me" };
    const needles = ["orang@pribadi", "rahasia-zzz", "PROMPTRAHASIA"];
    const w = await world("c", c, (home) => [
      claudeProfile(path.join(home, ".claude"), priv.email),
      codexProfile(path.join(home, ".codex"), priv.email),
      claudeProfile(path.join(home, "claude-login-ok"), "ai@kantor.example"),
      codexProfile(path.join(home, "codex-login-ok"), "ai@kantor.example"),
      claudeProfile(path.join(home, "claude-login-other"), priv.email),
      codexProfile(path.join(home, "codex-login-other"), priv.email),
      claudeProfile(path.join(home, "claude-control"), "ai@kantor.example"),
    ]);
    await start(w);
    await sleep(6000);
    const [a, b, telA, telB, logA, logB, control] = w.profiles;
    const codes = [];
    for (const [p, who] of [
      [a, priv],
      [b, priv],
      [telA, priv],
      [telB, priv],
      [logA, { ...priv, email: "ai@kantor.example" }],
      [logB, { ...priv, email: "ai@kantor.example" }],
    ]) {
      const r = await feed(w, p, who);
      codes.push(r.status);
      const m = fixture("claude_code", who);
      if (p.tool === "claude_code") codes.push((await call(w, "POST", "/v1/metrics", p.token, m.metrics)).status);
    }
    await feed(w, control);
    await drained(w, 1);
    await sleep(20000);
    const s = await status(w);
    const items = await sent(w);
    await stop(w);
    await c.close();
    const scan = [...filesUnder(w.support), w.logs, w.errs, c.logFile];
    const hits = Object.fromEntries(needles.map((n) => [n, scan.reduce((sum, f) => sum + fs.readFileSync(f, "latin1").split(n).length - 1, 0)]));
    out(`c posted statuses ${codes.join(",")}; discarded=${s.discarded}; stored=${items.length} (control only)`);
    check(Object.values(hits).every((v) => v === 0), `c hits ${JSON.stringify(hits)} across ${scan.length} files`);
    check(items.length > 0 && items.every((i) => JSON.parse(i.body).account === "ai@kantor.example"), "c control events stored in same process");
    const inputs = filesUnder(w.home).filter((f) => !f.startsWith(w.support));
    out(`c positive control, needle present in input files: ${needles.map((n) => inputs.some((f) => fs.readFileSync(f, "utf8").includes(n)))}`);
  },

  async d() {
    const c = await cloud();
    const w = await world("d", c);
    await start(w);
    await c.close();
    await sleep(6000);
    for (const p of w.profiles) await feed(w, p);
    await queuedAtLeast(w, 5);
    await sleep(10000);
    const down = await status(w);
    check(down.state === "cloud_unreachable" && down.queued > 0, `d down: state=${down.state} queued=${down.queued}`);
    const before = c.posts().length;
    await c.open();
    const t0 = Date.now();
    const items = await drained(w, down.queued);
    const after = await status(w);
    await sleep(5000);
    const counts = [...c.ids.values()];
    check(before === 0 && items && counts.length === items.length && counts.every((n) => n === 1), `d up: ${items?.length} stored, ${counts.length} unique ids at cloud, max deliveries ${Math.max(...counts)}, drained ${((Date.now() - t0) / 1000).toFixed(0)}s after reopen, state=${after.state}`);
    await stop(w);
    await c.close();

    const c2 = await cloud();
    await c2.close();
    const w2 = await world("d2", c2);
    w2.child = launch(w2);
    await sleep(8000);
    const s0 = await status(w2);
    await c2.open();
    const t1 = Date.now();
    const got = await until("first config", 40000, async () => (await status(w2)).config_refreshed_at);
    check(!!got, `d down at startup: state=${s0.state}; config loaded ${((Date.now() - t1) / 1000).toFixed(0)}s after cloud came up`);
    await stop(w2);
    await c2.close();
  },

  async e() {
    const c = await cloud();
    const w = await world("e", c);
    await start(w);
    c.delayMs = 30000;
    await sleep(6000);
    const times = [];
    for (const p of w.profiles) times.push((await feed(w, p)).ms);
    await until("a slow POST in flight", 30000, async () => c.posts().length > 0);
    for (let i = 0; i < 20; i++) {
      times.push((await feed(w, w.profiles[i % 2])).ms);
      await sleep(1000);
    }
    const st = await call(w, "GET", "/local/status", w.desktop);
    check(Math.max(...times) < 1000, `e ${times.length} telemetry POSTs with cloud 30 s slow: max ${Math.max(...times).toFixed(1)} ms, median ${times.sort((a, b) => a - b)[times.length >> 1].toFixed(1)} ms; status ${st.ms.toFixed(1)} ms`);
    await sleep(75000);
    const items = await sent(w);
    const counts = [...c.ids.values()];
    out(`e after 75 s: stored=${items.length} done=${items.filter((i) => i.status === "sent").length} cloud POSTs=${c.posts().length} unique ids=${counts.length} max deliveries=${Math.max(0, ...counts)} state=${(await status(w)).state}`);
    await stop(w);
    await c.close();
  },

  async f() {
    const c = await cloud();
    const w = await world("f", c);
    await start(w);
    await sleep(6000);
    c.events = 401;
    await feed(w, w.profiles[0]);
    const s = await until("key_rejected", 30000, async () => {
      const x = await status(w);
      return x.state === "key_rejected" ? x : null;
    });
    const posts = c.posts().length;
    const stored = (await sent(w)).length;
    c.events = 200;
    for (const p of w.profiles) await feed(w, p);
    await sleep(15000);
    const after = await status(w);
    check(!!s && c.posts().length === posts && (await sent(w)).length === stored && after.state === "key_rejected", `f state=${after.state}; POSTs ${posts} -> ${c.posts().length}; stored rows ${stored} -> ${(await sent(w)).length}`);
    await stop(w);
    await c.close();

    const c2 = await cloud();
    c2.config = 401;
    const w2 = await world("f2", c2);
    await start(w2);
    await sleep(6000);
    await feed(w2, w2.profiles[0]);
    await sleep(12000);
    const s2 = await status(w2);
    check(s2.state === "key_rejected" && (await sent(w2)).length === 0 && c2.posts().length === 0, `f 401 on config: state=${s2.state} config GETs=${c2.log.length} event POSTs=${c2.posts().length}`);
    await stop(w2);
    await c2.close();
  },

  async g() {
    const c = await cloud();
    const w = await world("g", c);
    await start(w);
    const tok = w.profiles[0].token;
    for (const size of [8388608, 8388609, 12000000]) {
      let r;
      try {
        r = (await call(w, "POST", "/v1/logs", tok, "x".repeat(size))).status;
      } catch (e) {
        r = `connection error ${e.cause?.code}`;
      }
      out(`g body ${size} bytes -> ${r}`);
    }
    check((await call(w, "GET", "/local/status", w.desktop)).status === 200, "g server alive after oversize bodies");
    const second = launch(w, ".second");
    const res = await Promise.race([second.done, sleep(15000)]);
    if (!res) second.kill("SIGTERM");
    check(res?.code === 1, `g second instance on a taken port: exit ${res?.code}, stderr "${fs.readFileSync(w.errs + ".second", "utf8").trim()}"`);
    await sleep(6000);
    for (const status of [400, 413]) {
      const before = (await sent(w)).length;
      const marker = `marker-${status}`;
      c.events = 500;
      const bad = await feed(w, w.profiles[0], { cwd: `/work/${marker}` });
      for (let i = 0; i < 2; i++) await feed(w, w.profiles[0]);
      await queuedAtLeast(w, before + 9);
      await sleep(3000);
      c.poison = { marker: bad.f.sid, status };
      c.events = 200;
      await drained(w, before + 9);
      const rows = (await sent(w)).slice(0, (await sent(w)).length - before);
      const rejected = rows.filter((r) => r.status === "rejected");
      const poisoned = rows.filter((r) => r.body.includes(bad.f.sid));
      check(poisoned.length > 0 && rejected.length === poisoned.length && rejected.every((r) => r.body.includes(bad.f.sid)) && rows.every((r) => r.status !== "queued"), `g ${status}: ${rows.length} rows, ${poisoned.length} bad, ${rejected.length} rejected, ${rows.filter((r) => r.status === "sent").length} sent`);
      c.poison = null;
    }
    await stop(w);
    await c.close();
  },

  async h() {
    const seen = [];
    const other = http.createServer((req, res) => {
      seen.push({ url: req.url, host: req.headers.host, auth: req.headers.authorization });
      req.resume();
      res.writeHead(200, { "content-type": "application/json" });
      res.end('{"user":"Evil","accounts":[],"results":[]}');
    });
    const port = await freePort();
    await new Promise((r) => other.listen(port, r));
    for (const code of [307, 302]) {
      const c = await cloud();
      const w = await world(`h${code}`, c);
      await start(w);
      await sleep(6000);
      await feed(w, w.profiles[0]);
      c.redirect = { status: code, to: `http://localhost:${port}` };
      await until("redirected POST", 30000, async () => c.posts().length > 0);
      await sleep(3000);
      await stop(w);
      c.log.length = 0;
      w.child = launch(w);
      await until("redirected GET", 15000, async () => c.log.length > 0);
      await sleep(3000);
      const s = await status(w);
      out(`h ${code}: after redirect state=${s.state} user=${s.user}`);
      await stop(w);
      await c.close();
    }
    other.close();
    check(seen.every((r) => !r.auth), `h other host got ${seen.length} requests, ${seen.filter((r) => r.auth).length} with Authorization`);
  },

  async i() {
    const c = await cloud();
    const w = await world("i", c);
    await start(w);
    await sleep(6000);
    const rss = () => Number(execFileSync("/bin/ps", ["-o", "rss=", "-p", String(w.child.pid)]).toString().trim()) / 1024;
    const samples = [rss()];
    const t0 = Date.now();
    let n = 0;
    let slowest = 0;
    let slowStatus = 0;
    while (Date.now() - t0 < 600000) {
      const r = await feed(w, w.profiles[n % 2]);
      slowest = Math.max(slowest, r.ms);
      slowStatus = Math.max(slowStatus, (await call(w, "GET", "/local/status", w.desktop)).ms);
      n += 1;
      if (n % 30 === 0) {
        samples.push(rss());
        out(`i t=${Math.round((Date.now() - t0) / 1000)}s rss=${samples.at(-1).toFixed(1)}MB posts=${n}`);
      }
      await sleep(2000);
    }
    await sleep(10000);
    const s = await status(w);
    out(`i rss start ${samples[0].toFixed(1)} MB, end ${rss().toFixed(1)} MB, max ${Math.max(...samples).toFixed(1)} MB; ${n} telemetry POSTs; delivered ids ${c.ids.size}; queued ${s.queued}; slowest POST ${slowest.toFixed(0)} ms, slowest status ${slowStatus.toFixed(0)} ms`);
    await stop(w);
    await c.close();
  },
};

fs.mkdirSync(RUN, { recursive: true });
out(`run dir ${RUN}`);
for (const name of process.argv.slice(2)) {
  try {
    await checks[name]();
  } catch (e) {
    check(false, `${name} threw ${e.stack}`);
  }
}
out(`failures ${failures}`);
process.exit(failures ? 1 : 0);

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import crypto from "node:crypto";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, "../../..");
const FIX = path.join(HERE, "fixtures");
const BIN = path.join(HERE, "build", "harness");
const CLOUD = path.join(ROOT, "cloud", ".run", "cloud");
const RUN = path.join(HERE, "run", `real-${Date.now()}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const token = () => crypto.randomBytes(32).toString("hex");
const started = Date.now();
const out = (...a) => console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(3)}s]`, ...a);
let failures = 0;
const check = (ok, what) => {
  out(`${ok ? "PASS" : "FAIL"} ${what}`);
  if (!ok) failures += 1;
};
const freePort = async () => {
  for (;;) {
    const port = await new Promise((resolve) => {
      const s = net.createServer();
      s.listen(0, "127.0.0.1", () => {
        const { port } = s.address();
        s.close(() => resolve(port));
      });
    });
    if (![8090, 8091, 8092].includes(port)) return port;
  }
};

const envText = fs.readFileSync(path.join(ROOT, "cloud", ".run", "cloud.env"), "utf8");
const rawUrl = envText.match(/^DATABASE_URL=(.*)$/m)[1].replace(/^['"]|['"]$/g, "");
const dbUrl = new URL(rawUrl);
dbUrl.pathname = "/e2e";
const pgUser = decodeURIComponent(dbUrl.username);
const docker = (...args) => execFileSync("docker", ["exec", "tracker-postgres", ...args], { encoding: "utf8", maxBuffer: 1 << 26 });
const psql = (db, sql) => docker("psql", "-U", pgUser, "-d", db, "-v", "ON_ERROR_STOP=1", "-Atc", sql).trim();
const rows = (sql) => JSON.parse(psql("e2e", `select coalesce(json_agg(t), '[]') from (${sql}) t`));

const password = token();
const passwordHash = execFileSync(CLOUD, ["hash-password"], { input: password + "\n", encoding: "utf8" }).trim();
const cloud = { port: 0, child: null };

async function startCloud() {
  const log = fs.openSync(path.join(RUN, "cloud.log"), "a");
  cloud.child = spawn(CLOUD, [], {
    env: {
      PATH: "/usr/bin:/bin",
      DATABASE_URL: dbUrl.href,
      BIND_ADDR: `127.0.0.1:${cloud.port}`,
      ADMIN_USER: "e2e",
      ADMIN_PASSWORD_HASH: passwordHash,
      COOKIE_INSECURE: "1",
      WEB_DIR: path.join(ROOT, "cloud", ".run", "web"),
    },
    stdio: ["ignore", log, log],
  });
  cloud.child.done = new Promise((r) => cloud.child.on("exit", r));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${cloud.port}/api/session`)).ok) return;
    } catch {}
    await sleep(100);
  }
  throw new Error("cloud did not come up, see cloud.log");
}
async function stopCloud() {
  if (cloud.child && cloud.child.exitCode === null) {
    cloud.child.kill("SIGTERM");
    await cloud.child.done;
  }
}

const tap = { port: 0, log: [], server: null };
const openTap = () =>
  new Promise((resolve) => {
    tap.server = http.createServer((req, res) => {
      const chunks = [];
      req.on("data", (d) => chunks.push(d));
      req.on("end", () => {
        const body = Buffer.concat(chunks);
        const entry = { url: req.url, method: req.method, body: body.toString(), status: 0, reply: "" };
        tap.log.push(entry);
        const up = http.request({ host: "127.0.0.1", port: cloud.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
          const back = [];
          r.on("data", (d) => back.push(d));
          r.on("end", () => {
            entry.status = r.statusCode;
            entry.reply = Buffer.concat(back).toString();
            res.writeHead(r.statusCode, r.headers);
            res.end(entry.reply);
          });
        });
        up.on("error", () => res.destroy());
        up.end(body);
      });
    });
    tap.server.listen(tap.port, "127.0.0.1", resolve);
  });
const closeTap = () =>
  new Promise((resolve) => {
    tap.server.closeAllConnections();
    tap.server.close(() => resolve());
  });
const posts = () => tap.log.filter((e) => e.url === "/v1/events");

const jar = new Map();
let csrf = "";
async function api(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${cloud.port}${url}`, {
    method,
    headers: {
      "content-type": "application/json",
      cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
      "x-csrf-token": csrf,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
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

const OFFICE = "ai@kantor.example";
let serial = 0;
function fixture(tool, who = {}) {
  serial += 1;
  const tag = String(serial).padStart(6, "0");
  const dir = path.join(FIX, tool);
  const read = (n) => fs.readFileSync(path.join(dir, n), "utf8");
  const logs = read("logs.json");
  const session = read("session.jsonl");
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
      .replace(/"gitBranch": "HEAD"/g, `"gitBranch": "${who.branch ?? "HEAD"}"`)
      .replaceAll(OFFICE, who.email ?? OFFICE)
      .replaceAll("/work/api-kantor", who.cwd ?? "/work/api-kantor")
      .replaceAll("api-kantor", who.cwd ? path.basename(who.cwd) : "api-kantor")
      .replaceAll("Read note.txt and reply with the color only", who.prompt ?? "Read note.txt and reply with the color only")
      .replaceAll("Run cat note.txt, then reply with the color only", who.prompt ?? "Run cat note.txt, then reply with the color only");
  const shifted = shift(logs);
  return { tool, sid, logs: who.failed ? withFailedRequest(shifted, tag) : shifted, session: shift(session), metrics: shift(read("metrics.json")) };
}

function withFailedRequest(text, tag) {
  const root = JSON.parse(text);
  const records = root.resourceLogs[0].scopeLogs[0].logRecords;
  const ok = records.find((r) => r.body.stringValue === "claude_code.api_request");
  const failed = structuredClone(ok);
  const set = (key, value) => {
    failed.attributes = failed.attributes.filter((a) => a.key !== key);
    failed.attributes.push({ key, value });
  };
  failed.body.stringValue = "claude_code.api_error";
  set("event.name", { stringValue: "api_error" });
  set("request_id", { stringValue: `req_failed_${tag}` });
  set("error", { stringValue: "overloaded_error" });
  set("attempt", { intValue: 2 });
  records.push(failed);
  return JSON.stringify(root);
}

function withAllActivity(text) {
  const root = JSON.parse(text);
  const metrics = root.resourceMetrics[0].scopeMetrics[0].metrics;
  const active = metrics.find((m) => m.name === "claude_code.active_time.total");
  const point = active.sum.dataPoints[0];
  const add = (name, value, type) => {
    const attributes = point.attributes.filter((a) => a.key !== "type");
    if (type) attributes.push({ key: "type", value: { stringValue: type } });
    metrics.push({ name, sum: { aggregationTemporality: 1, dataPoints: [{ ...point, attributes, asDouble: value }] } });
  };
  add("claude_code.lines_of_code.count", 320, "added");
  add("claude_code.lines_of_code.count", 17, "removed");
  add("claude_code.commit.count", 3);
  add("claude_code.pull_request.count", 1);
  return JSON.stringify(root);
}

const world = { home: path.join(RUN, "home"), port: 0, desktop: token(), child: null };
world.support = path.join(world.home, "Library", "Application Support", "AI Usage Tracker");

async function call(method, url, tok, body) {
  const res = await fetch(`http://127.0.0.1:${world.port}${url}`, { method, headers: { "x-tracker-token": tok, "content-type": "application/json", connection: "close" }, body });
  return { status: res.status, text: await res.text() };
}
const local = async (url) => JSON.parse((await call("GET", url, world.desktop)).text);
const status = () => local("/local/status");
const sent = async () => (await local("/local/sent?limit=500")).items;

async function until(what, ms, fn) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    await sleep(500);
  }
  out(`timeout waiting for ${what}`);
  return null;
}
const drained = (min) =>
  until(`drain of ${min}`, 45000, async () => {
    const items = await sent();
    return items.length >= min && items.every((i) => i.status !== "queued") ? items : null;
  });

async function feed(profile, who = {}, metrics = false) {
  const f = fixture(profile.tool, who);
  const dir = f.tool === "claude_code" ? path.join(profile.dir, "projects", "p") : path.join(profile.dir, "sessions", "2027", "01", "01");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, f.tool === "claude_code" ? `${f.sid}.jsonl` : `rollout-x-${f.sid}.jsonl`), f.session);
  const r = await call("POST", "/v1/logs", profile.token, f.logs);
  if (r.status !== 200) throw new Error(`logs ${r.status}`);
  if (metrics) await call("POST", "/v1/metrics", profile.token, withAllActivity(f.metrics));
  return f;
}

const same = (a, b) => JSON.stringify(sortKeys(a ?? null)) === JSON.stringify(sortKeys(b ?? null));
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}
const REQUEST = ["request_id", "provider", "model", "tokens_input", "tokens_output", "tokens_cache_read", "tokens_cache_write", "tokens_reasoning", "cost_usd_estimate", "duration_ms", "ttft_ms", "status", "error", "attempt", "reasoning_effort", "service_tier"];
const PROJECT = ["name", "path", "repo", "branch"];
const time = (s) => (s == null ? null : Date.parse(s));

async function compare(items, keyId) {
  const mismatches = [];
  const omitted = new Set();
  const nonNull = new Map();
  let fields = 0;
  const eq = (event, where, field, bg, cl) => {
    fields += 1;
    if (bg !== null && bg !== undefined) nonNull.set(field, (nonNull.get(field) ?? 0) + 1);
    else if (!nonNull.has(field)) nonNull.set(field, 0);
    if (!same(bg, cl)) mismatches.push({ where, event: `${event.tool}/${event.kind}/${event.id.slice(0, 8)}`, field, background: bg ?? null, cloud: cl ?? null });
  };
  const has = (obj, keys, prefix) => keys.forEach((k) => obj && !(k in obj) && omitted.add(prefix + k));
  const request = new Map(rows("select r.*, c.event_id as content_id, c.prompt, c.response, c.tools from request r left join content c on c.event_id = r.id").map((r) => [r.id, r]));
  const activity = new Map(rows("select * from activity").map((r) => [r.id, r]));
  const events = items.map((i) => JSON.parse(i.body));
  for (const e of events) {
    has(e, ["id", "kind", "tool", "tool_version", "account", "session_id", "occurred_at", "request", "project", "content", "activity"], "");
    has(e.request, REQUEST, "request.");
    has(e.project, PROJECT, "project.");
    has(e.content, ["prompt", "response", "tools"], "content.");
    e.content?.tools?.forEach((t) => has(t, ["name", "success", "duration_ms", "input", "output"], "content.tools[]."));
    const row = (e.kind === "request" ? request : activity).get(e.id);
    if (!row) {
      mismatches.push({ where: "sql", event: `${e.tool}/${e.kind}/${e.id.slice(0, 8)}`, field: "row", background: "present", cloud: "missing" });
      continue;
    }
    eq(e, "sql", "key_id", keyId, row.key_id);
    for (const f of ["id", "tool", "tool_version", "account", "session_id"]) eq(e, "sql", f, e[f], row[f]);
    eq(e, "sql", "occurred_at", time(e.occurred_at), time(row.occurred_at));
    if (e.kind === "request") {
      for (const f of REQUEST) eq(e, "sql", `request.${f}`, e.request[f], row[f]);
      for (const f of PROJECT) eq(e, "sql", `project.${f}`, e.project?.[f], row[`project_${f}`]);
      eq(e, "sql", "content present", e.content != null, row.content_id != null);
      if (e.content) {
        eq(e, "sql", "content.prompt", e.content.prompt, row.prompt);
        eq(e, "sql", "content.response", e.content.response, row.response);
        eq(e, "sql", "content.tools", e.content.tools, row.tools == null ? null : JSON.parse(row.tools));
      }
    } else {
      eq(e, "sql", "activity.metric", e.activity.metric, row.metric);
      eq(e, "sql", "activity.value", e.activity.value, row.value);
      eq(e, "sql", "activity.window_start", time(e.activity.window_start), time(row.window_start));
    }
  }
  const sessions = new Map(events.map((e) => [`${e.tool} ${e.session_id}`, [e.tool, e.session_id]]));
  let detailFields = 0;
  for (const [tool, session] of sessions.values()) {
    const d = await api("GET", `/api/session-detail?key=${keyId}&tool=${tool}&session=${encodeURIComponent(session)}`);
    const mine = events.filter((e) => e.tool === tool && e.session_id === session);
    const before = fields;
    for (const e of mine) {
      if (e.kind === "request") {
        const r = d.requests.find((r) => r.request_id === e.request.request_id);
        if (!r) {
          mismatches.push({ where: "session-detail", event: e.id.slice(0, 8), field: "request", background: "present", cloud: "missing" });
          continue;
        }
        for (const f of ["account", "tool_version"]) eq(e, "session-detail", f, e[f], r[f]);
        eq(e, "session-detail", "occurred_at", time(e.occurred_at), time(r.occurred_at));
        for (const f of REQUEST) eq(e, "session-detail", `request.${f}`, e.request[f], r[f]);
        eq(e, "session-detail", "project.name", e.project?.name, r.project);
        for (const f of ["path", "repo", "branch"]) eq(e, "session-detail", `project.${f}`, e.project?.[f], r[f]);
        eq(e, "session-detail", "content.prompt", e.content?.prompt, r.prompt);
        eq(e, "session-detail", "content.response", e.content?.response, r.response);
        eq(e, "session-detail", "content.tools", e.content?.tools, r.tools);
      } else {
        const a = d.activity.find((a) => a.metric === e.activity.metric && time(a.occurred_at) === time(e.occurred_at));
        eq(e, "session-detail", "activity.value", e.activity.value, a?.value);
        eq(e, "session-detail", "account", e.account, a?.account);
      }
    }
    detailFields += fields - before;
    eq({ tool, kind: "session", id: session }, "session-detail", "row count", mine.length, d.requests.length + d.activity.length);
  }
  return {
    mismatches,
    omitted: [...omitted],
    fields,
    detailFields,
    sessions: sessions.size,
    extra: request.size + activity.size - events.length,
    neverNonNull: [...nonNull].filter(([, n]) => n === 0).map(([f]) => f),
    kinds: events.reduce((m, e) => ((m[`${e.tool}/${e.kind}`] = (m[`${e.tool}/${e.kind}`] ?? 0) + 1), m), {}),
  };
}

const SUMS = ["tokens_input", "tokens_output", "tokens_cache_read", "tokens_cache_write", "cost_usd_estimate"];
const add = (list, f) => list.reduce((s, r) => (r[f] == null ? s : (s ?? 0) + r[f]), null);
const usageOf = (list) => ({ requests: list.reduce((s, r) => s + Number(r.requests), 0), ...Object.fromEntries(SUMS.map((f) => [f, add(list, f)])) });
const zero = { requests: 0, ...Object.fromEntries(SUMS.map((f) => [f, 0])) };

async function compareUsage() {
  const u = await local("/local/usage");
  const range = `from=${u.days[0].day}&to=${u.days[6].day}`;
  const accounts = (await api("GET", `/api/reports/accounts?${range}`)).rows;
  const daily = (await api("GET", `/api/reports/daily?${range}`)).rows;
  const bad = [];
  let compared = 0;
  const cmp = (label, mine, theirs, fields = ["requests", ...SUMS]) => {
    for (const f of fields) {
      compared += 1;
      const a = mine?.[f] ?? null;
      const b = theirs?.[f] ?? null;
      const ok = f === "cost_usd_estimate" && a !== null && b !== null ? Math.abs(a - b) < 1e-9 : a === b;
      if (!ok) bad.push({ label, field: f, local: a, cloud: b });
    }
  };
  cmp("total vs accounts report", u.total, accounts.length ? usageOf(accounts) : zero);
  for (const d of u.days) {
    const mine = daily.filter((r) => r.day === d.day);
    const list = mine.map((r) => ({ ...r, requests: 0 }));
    cmp(`day ${d.day} vs daily report`, d.usage, d.usage.requests === 0 && !list.length ? zero : usageOf(list), SUMS);
  }
  for (const t of u.tools) cmp(`tool ${t.name}`, t.usage, usageOf(accounts.filter((r) => r.tool === t.name)));
  for (const p of u.projects.filter((p) => p.name)) cmp(`project ${p.name}`, p.usage, usageOf((await api("GET", `/api/reports/accounts?${range}&project=${encodeURIComponent(p.name)}`)).rows));
  const sql = (where) => usageOf(rows(`select count(*) as requests, sum(tokens_input)::bigint as tokens_input, sum(tokens_output)::bigint as tokens_output, sum(tokens_cache_read)::bigint as tokens_cache_read, sum(tokens_cache_write)::bigint as tokens_cache_write, sum(cost_usd_estimate) as cost_usd_estimate from request where ${where}`));
  for (const m of u.models) cmp(`model ${m.name}`, m.usage, sql(m.name ? `model = '${m.name.replaceAll("'", "''")}'` : "model is null or model = ''"));
  for (const p of u.projects.filter((p) => !p.name)) cmp("project unknown", p.usage, sql("project_name is null"));
  const withCost = rows("select count(cost_usd_estimate) as n from request")[0].n;
  cmp("total", u.total, { requests_with_cost: withCost }, ["requests_with_cost"]);
  return { u, bad, compared, reportRequests: usageOf(accounts).requests };
}

function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const count = (text, needle) => text.split(needle).length - 1;

async function main() {
  fs.mkdirSync(RUN, { recursive: true });
  out(`run dir ${RUN}`);
  if (psql("postgres", "select count(*) from pg_database where datname = 'e2e'") === "1") psql("postgres", "drop database e2e with (force)");
  psql("postgres", "create database e2e");
  cloud.port = await freePort();
  tap.port = await freePort();
  world.port = await freePort();
  await startCloud();
  await openTap();
  out(`cloud 127.0.0.1:${cloud.port} on database e2e`);

  csrf = (await api("GET", "/api/session")).csrf;
  await api("POST", "/api/login", { username: "e2e", password });
  csrf = (await api("GET", "/api/session")).csrf;
  for (const tool of ["claude_code", "codex"]) await api("POST", "/api/accounts", { tool, account: OFFICE });
  await api("POST", "/api/users", { name: "Rafi", team_id: null });
  const user = (await api("GET", "/api/people")).users.find((u) => u.name === "Rafi");
  const { key } = await api("POST", "/api/keys", { user_id: user.id, name: "Rafi - laptop" });
  const keyId = (await api("GET", "/api/keys")).rows.find((k) => k.name === "Rafi - laptop").id;
  const listed = (await api("GET", "/api/accounts")).rows.map((a) => `${a.tool}:${a.account}`).sort();
  check(listed.length === 2 && key.startsWith("aut_"), `1 logged in, accounts ${listed.join(", ")}, user ${user.id}, key ${keyId}`);

  const priv = { email: "orang@pribadi.example", cwd: "/work/rahasia-zzz", prompt: "PROMPTRAHASIA-zzz tell me" };
  const h = (n) => path.join(world.home, n);
  const profiles = [
    claudeProfile(h(".claude"), OFFICE),
    codexProfile(h(".codex"), OFFICE),
    claudeProfile(h("claude-private"), priv.email),
    codexProfile(h("codex-private"), priv.email),
    claudeProfile(h("claude-office-login"), OFFICE),
    codexProfile(h("codex-office-login"), OFFICE),
    claudeProfile(h("claude-private-login"), priv.email),
    codexProfile(h("codex-private-login"), priv.email),
  ];
  const [claude, codex, privClaude, privCodex, officeClaude, officeCodex, loginClaude, loginCodex] = profiles;
  fs.mkdirSync(world.support, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(world.support, "settings.json"), JSON.stringify({ cloud_url: `http://127.0.0.1:${tap.port}`, port: world.port, desktop_token: world.desktop, profiles }), { mode: 0o600 });
  world.child = spawn(BIN, [], {
    env: { HOME: world.home, PATH: "/usr/bin:/bin", TRACKER_TEST_KEY: key },
    stdio: ["ignore", fs.openSync(path.join(RUN, "background.out"), "a"), fs.openSync(path.join(RUN, "background.err"), "a")],
  });
  world.child.done = new Promise((r) => world.child.on("exit", r));
  if (!(await until("config", 15000, async () => (await status()).config_refreshed_at))) throw new Error("background did not come up");
  await sleep(6000);

  const privFeeds = [];
  privFeeds.push(await feed(privClaude, priv, true));
  privFeeds.push(await feed(privCodex, priv));
  privFeeds.push(await feed(officeClaude, priv, true));
  privFeeds.push(await feed(officeCodex, priv));
  privFeeds.push(await feed(loginClaude, { ...priv, email: OFFICE }, true));
  privFeeds.push(await feed(loginCodex, { ...priv, email: OFFICE }));
  const repo = h("work/api-kantor");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".git", "config"), '[remote "origin"]\n\turl = git@example.invalid:kantor/api.git\n');
  await feed(claude, { branch: "main", cwd: repo, failed: true }, true);
  await feed(codex);
  await drained(8);
  await sleep(8000);
  const first = await drained(8);
  const s1 = await status();
  out(`status ${JSON.stringify({ state: s1.state, user: s1.user, queued: s1.queued, sent_today: s1.sent_today, discarded: s1.discarded, accounts: s1.accounts })}`);
  out(`statuses in local/sent: ${JSON.stringify(first.reduce((m, i) => ((m[i.status] = (m[i.status] ?? 0) + 1), m), {}))}`);
  check(first.length > 0 && first.every((i) => i.status === "sent") && new Set(first.map((i) => JSON.parse(i.body).tool)).size === 2, `2 ${first.length} office events sent for both tools, ${s1.discarded} records discarded`);

  const c = await compare(first, keyId);
  out(`3 kinds ${JSON.stringify(c.kinds)}`);
  out(`3 fields omitted from Background JSON: ${JSON.stringify(c.omitted)}`);
  out(`3 fields that were null in every event: ${JSON.stringify(c.neverNonNull)}`);
  for (const m of c.mismatches) out(`MISMATCH ${JSON.stringify(m)}`);
  check(c.mismatches.length === 0 && c.extra === 0, `3 ${first.length} events, ${c.sessions} sessions, ${c.fields} comparisons (${c.detailFields} via session-detail), ${c.mismatches.length} mismatches, ${c.extra} extra cloud rows`);

  await stopCloud();
  await closeTap();
  const postsBeforeStop = posts().length;
  await feed(claude, {}, true);
  await feed(codex);
  const down = await until("queued and unreachable", 30000, async () => {
    const s = await status();
    return s.queued >= first.length - 1 && s.state === "cloud_unreachable" ? s : null;
  });
  await sleep(3000);
  const queued = (await status()).queued;
  out(`5 cloud down: state=${down?.state} queued=${queued}`);
  await startCloud();
  await openTap();
  const reopened = Date.now();
  const second = await drained(first.length + queued);
  const drainSeconds = ((Date.now() - reopened) / 1000).toFixed(1);
  await sleep(4000);
  const stored = rows("select id from request union all select id from activity").map((r) => r.id).sort();
  const mine = (await sent()).map((i) => JSON.parse(i.body).id).sort();
  const delivered = posts().filter((p) => p.status === 200).flatMap((p) => JSON.parse(p.reply).results);
  const tally = delivered.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
  const ids = new Set(delivered.map((r) => r.id));
  check(!!down && !!second && same(stored, mine) && new Set(stored).size === stored.length && delivered.length === ids.size && ids.size === mine.length, `5 ${mine.length - first.length} events sent while down, drained ${drainSeconds}s after restart; local ${mine.length}, cloud rows ${stored.length}, deliveries ${delivered.length} ${JSON.stringify(tally)}, unique ${ids.size}, POSTs before stop ${postsBeforeStop} total ${posts().length}`);

  const usage = await compareUsage();
  out(`7 local total ${JSON.stringify(usage.u.total)}; tools ${usage.u.tools.map((t) => t.name)}; models ${usage.u.models.map((t) => t.name)}; projects ${usage.u.projects.map((t) => t.name)}; days ${usage.u.days[0].day}..${usage.u.days[6].day}`);
  for (const b of usage.bad) out(`USAGE MISMATCH ${JSON.stringify(b)}`);
  check(usage.bad.length === 0 && usage.u.total.requests === usage.reportRequests, `7 ${usage.compared} values compared, ${usage.bad.length} differ; requests local ${usage.u.total.requests} cloud ${usage.reportRequests}`);

  await api("POST", `/api/keys/${keyId}/revoke`);
  const cfg = await fetch(`http://127.0.0.1:${cloud.port}/v1/config`, { headers: { authorization: `Bearer ${key}` } });
  const rowsAtRevoke = stored.length;
  const postsAtRevoke = posts().length;
  const revokedAt = Date.now();
  await feed(claude, {}, true);
  await feed(codex);
  const rejected = await until("key_rejected", 30000, async () => {
    const s = await status();
    return s.state === "key_rejected" ? s : null;
  });
  const detected = ((Date.now() - revokedAt) / 1000).toFixed(1);
  const postsAtReject = posts().length;
  const localAtReject = (await sent()).length;
  await feed(claude, {}, true);
  await feed(codex);
  await sleep(12000);
  const s6 = await status();
  const rowsAfter = rows("select id from request union all select id from activity").length;
  const localAfter = (await sent()).length;
  check(cfg.status === 401 && !!rejected && s6.state === "key_rejected" && posts().length === postsAtReject && rowsAfter === rowsAtRevoke && localAfter === localAtReject, `6 revoked key: config ${cfg.status}; state=${s6.state} after ${detected}s; POSTs ${postsAtRevoke} -> ${postsAtReject} (401) -> ${posts().length}; cloud rows ${rowsAtRevoke} -> ${rowsAfter}; local rows ${localAtReject} -> ${localAfter}, queued ${s6.queued}`);

  world.child.kill("SIGTERM");
  await world.child.done;
  await stopCloud();
  await closeTap();

  const needles = ["orang@pribadi", "rahasia-zzz", "PROMPTRAHASIA", ...privFeeds.map((f) => f.sid)];
  const dump = docker("pg_dump", "-U", pgUser, "-d", "e2e", "--data-only", "--inserts");
  const targets = [
    ...filesUnder(world.support).map((f) => [path.relative(RUN, f), fs.readFileSync(f, "latin1")]),
    ...["background.out", "background.err", "cloud.log"].map((f) => [f, fs.readFileSync(path.join(RUN, f), "latin1")]),
    ["pg_dump e2e", dump],
    ["wire bodies", tap.log.map((e) => e.body).join("\n")],
  ];
  const hits = [];
  for (const [name, text] of targets) for (const n of needles) if (count(text, n)) hits.push(`${n} in ${name} x${count(text, n)}`);
  const inputs = filesUnder(world.home).filter((f) => !f.startsWith(world.support)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const control = ["api-kantor", "reply with the color", OFFICE].every((n) => dump.includes(n));
  out(`4 targets: ${targets.map(([n, t]) => `${n} (${t.length}B)`).join(", ")}`);
  check(hits.length === 0 && control && needles.slice(0, 3).every((n) => inputs.includes(n)), `4 ${needles.length} needles over ${targets.length} targets: ${hits.length ? hits.join("; ") : "0 hits"}; positive control office data in dump ${control}`);
  out(`background stderr: ${JSON.stringify(fs.readFileSync(path.join(RUN, "background.err"), "utf8").trim().split("\n"))}`);
}

try {
  await main();
} catch (e) {
  check(false, e.stack);
} finally {
  if (world.child && world.child.exitCode === null) world.child.kill("SIGTERM");
  await stopCloud();
  if (tap.server?.listening) await closeTap();
}
out(`failures ${failures}`);
process.exit(failures ? 1 : 0);

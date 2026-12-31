import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const base = 'http://127.0.0.1:8091'
const password = readFileSync(new URL('../../.run/admin-password', import.meta.url), 'utf8').trim()
const jar = new Map()
let csrf = ''

async function call(path, body, headers = {}) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      ...(csrf && { 'x-csrf-token': csrf }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  for (const line of response.headers.getSetCookie()) {
    const [name, value] = line.split(';')[0].split('=')
    jar.set(name, value)
  }
  const text = await response.text()
  if (!response.ok && response.status !== 409) throw new Error(`${path} ${response.status} ${text}`)
  return text ? JSON.parse(text) : null
}

csrf = (await call('/api/session')).csrf
await call('/api/login', { username: 'admin', password })
csrf = (await call('/api/session')).csrf

for (const name of ['Engineering', 'Product', 'Design and Research']) await call('/api/teams', { name })
const teams = Object.fromEntries((await call('/api/people')).teams.map((t) => [t.name, t.id]))

const people = [
  ['Rafi Pratama', 'Engineering'],
  ['Sinta Maharani', 'Engineering'],
  ['Budi Santoso', 'Engineering'],
  ['Maria Theresia Kusumawardhani Hadiningrat', 'Design and Research'],
  ['Andi Wijaya', 'Product'],
  ['Nadia Putri', null],
]
const existing = (await call('/api/people')).users.map((u) => u.name)
for (const [name, team] of people) if (!existing.includes(name)) await call('/api/users', { name, team_id: team ? teams[team] : null })
const users = Object.fromEntries((await call('/api/people')).users.map((u) => [u.name, u.id]))

const accounts = [
  ['claude_code', 'engineering-ai@kantor.example'],
  ['codex', 'codex-team@kantor.example'],
  ['claude_code', 'design-and-research-shared-account@subsidiary.kantor.example'],
]
for (const [tool, account] of accounts) await call('/api/accounts', { tool, account })
execFileSync('docker', [
  'exec', 'tracker-postgres', 'psql', '-U', 'tracker', '-d', 'preview', '-c',
  `UPDATE accounts SET registered_at = now() - interval '30 days' WHERE account IN (${accounts.map(([, a]) => `'${a}'`).join(',')})`,
])

const keys = []
for (const [name] of people.slice(0, 5)) {
  const label = `${name.split(' ')[0]} - MacBook`
  const { key } = await call('/api/keys', { user_id: users[name], name: label })
  keys.push({ name, key })
}
await call('/api/keys', { user_id: users['Nadia Putri'], name: 'Nadia - ThinkPad' })

const projects = ['api-kantor', 'web-admin', 'mobile-app', 'data-pipeline-for-quarterly-finance-reconciliation']
const prompts = [
  'Fix the failing login test and explain why it broke.',
  'Why does this template render <script>alert("xss")</script> <img src=x onerror=alert(1)> as text?',
  'Write a SQL query for monthly revenue grouped by region.',
  'Refactor the report handler so filters are parsed once.',
]
const answers = [
  'The test relied on the server clock. I pinned the time and the test passes now.',
  'Because the value is escaped. <b>This bold tag</b> and <iframe src="https://example.com"></iframe> must stay plain text.\n\n```html\n<div onclick="steal()">hello</div>\n```',
  "SELECT region, date_trunc('month', paid_at) AS month, sum(amount)\nFROM invoices\nGROUP BY 1, 2\nORDER BY 2, 1;",
  null,
]
const hash = (...parts) => createHash('sha256').update(parts.join('\n')).digest('hex')
let seed = 7
const random = (max) => (seed = (seed * 48271) % 2147483647) % max

let sent = 0
for (const [index, { name, key }] of keys.entries()) {
  const events = []
  const own = index === 3 ? accounts[2] : null
  for (let back = 13; back >= 0; back--) {
    if (random(6) === 0 && back > 1) continue
    const busy = back === 4 ? 9 : 1
    for (let s = 0; s < 1 + random(2); s++) {
      const [tool, account] = own ?? accounts[(index + s + back) % 2]
      const session = `${tool}-${index}-${back}-${s}`
      const start = Date.now() - back * 864e5 - (s + 1) * 36e5 - random(18e5)
      const project = projects[random(projects.length)]
      const count = (2 + random(4)) * busy
      for (let r = 0; r < count; r++) {
        const at = new Date(start + r * 40000).toISOString()
        const pick = random(prompts.length)
        const silent = back % 5 === 3
        events.push({
          id: hash(tool, account, session, `r${r}`),
          kind: 'request',
          tool,
          tool_version: tool === 'codex' ? '0.146.0' : '2.1.162',
          account,
          session_id: session,
          occurred_at: at,
          request: {
            request_id: `r${r}`,
            provider: tool === 'codex' ? 'openai' : 'anthropic',
            model: tool === 'codex' ? 'gpt-5' : 'claude-sonnet-5-5',
            tokens_input: 2000 + random(18000),
            tokens_output: 200 + random(2800),
            tokens_cache_read: random(30000),
            tokens_cache_write: random(4000),
            tokens_reasoning: tool === 'codex' ? random(200) : null,
            cost_usd_estimate: tool === 'codex' && back % 3 === 0 ? null : (5 + random(180)) / 1000,
            duration_ms: 900 + random(20000),
            ttft_ms: 200 + random(900),
            status: r === 2 && back === 1 ? 'error' : 'ok',
            error: r === 2 && back === 1 ? 'rate_limit_exceeded' : null,
            attempt: 1,
            reasoning_effort: tool === 'codex' ? 'medium' : null,
            service_tier: null,
          },
          project: { name: project, path: `/Users/dev/work/${project}`, repo: null, branch: 'main' },
          content: silent
            ? null
            : {
                prompt: prompts[pick],
                response: answers[pick],
                tools: [
                  { name: 'Read', success: true, duration_ms: 12, input: { file_path: 'src/<main>.ts' }, output: '<h1>not a heading</h1>' },
                  { name: 'Bash', success: random(4) !== 0, duration_ms: 840, input: { command: 'npm test' }, output: null },
                ],
              },
          activity: null,
        })
      }
      for (const [metric, value] of [['active_seconds', 600 + random(5000)], ['lines_added', 20 + random(400)], ['lines_removed', random(150)], ['commits', random(4)]]) {
        const at = new Date(start + 60000).toISOString()
        events.push({
          id: hash(tool, account, session, metric, at, at),
          kind: 'activity',
          tool,
          tool_version: null,
          account,
          session_id: session,
          occurred_at: at,
          request: null,
          project: null,
          content: null,
          activity: { metric, value, window_start: at },
        })
      }
    }
  }
  for (let i = 0; i < events.length; i += 100) {
    const { results } = await call('/v1/events', { events: events.slice(i, i + 100) }, { authorization: `Bearer ${key}` })
    sent += results.filter((r) => r.status === 'accepted').length
  }
  console.log(name, events.length)
}
execFileSync('docker', [
  'exec', 'tracker-postgres', 'psql', '-U', 'tracker', '-d', 'preview', '-c',
  "UPDATE keys SET last_data_at = now() - interval '3 days' WHERE name = 'Andi - MacBook'",
])
console.log('accepted', sent)

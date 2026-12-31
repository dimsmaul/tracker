import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { capture } from './capture.mjs'

const root = new URL('../../', import.meta.url).pathname
const out = `${root}docs/screens/`
mkdirSync(out, { recursive: true })
const password = readFileSync(`${root}.run/admin-password`, 'utf8').trim()
const settings = Object.fromEntries(
  readFileSync(`${root}.run/cloud.env`, 'utf8')
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => {
      const at = line.indexOf('=')
      return [line.slice(0, at).replace(/^export /, ''), line.slice(at + 1).replace(/^(['"])(.*)\1$/, '$2')]
    }),
)
const database = `preview_empty_${Date.now().toString().slice(-6)}`
execFileSync('docker', ['exec', 'tracker-postgres', 'psql', '-U', 'tracker', '-d', 'preview', '-c', `CREATE DATABASE ${database}`])
const url = new URL(settings.DATABASE_URL)
url.pathname = `/${database}`
const base = 'http://127.0.0.1:8092'
const server = spawn(`${root}.run/cloud-preview`, [], {
  env: { ...process.env, ...settings, DATABASE_URL: url.href, BIND_ADDR: '127.0.0.1:8092', COOKIE_INSECURE: '1', WEB_DIR: `${root}web/dist` },
  stdio: 'ignore',
})
console.log('server pid', server.pid, 'database', database)

const problems = []
let browser
try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(`${base}/api/session`).then((r) => r.ok, () => false)) break
    await new Promise((done) => setTimeout(done, 200))
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('console', (m) => m.type() === 'error' && problems.push(`${page.url()} ${m.text()}`))
  page.on('pageerror', (e) => problems.push(e.message))
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const dialog = () => page.locator('[role=dialog],[role=alertdialog]')
  const closed = () => dialog().waitFor({ state: 'detached' })
  const take = capture(page, out, problems)
  const shot = (name, mobile = true) => take(name, { mobile, mask: [page.locator('[data-secret]')] })

  await page.goto(base)
  await page.getByLabel('Username').fill('admin')
  await page.getByLabel('Password').fill(password)
  await button('Sign in').click()
  await page.getByText('No usage in this period').first().waitFor()
  await page.getByText('0 of 0').waitFor()
  await shot('empty-dashboard')

  for (const [path, name] of [
    ['/reports/accounts', 'empty-by-account'],
    ['/sessions', 'empty-sessions'],
    ['/accounts', 'empty-accounts'],
    ['/people', 'empty-people'],
  ]) {
    await page.goto(base + path)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await shot(name)
  }

  await page.goto(`${base}/accounts`)
  await button('Add account').first().click()
  await page.getByLabel('AI account (email or username)').fill('ai@kantor.example')
  await button('Add account', dialog()).click()
  await closed()
  await page.goto(`${base}/people`)
  await button('Add laptop').first().click()
  await page.getByRole('combobox', { name: 'Person' }).click()
  await page.getByPlaceholder('Search person...').fill('Rafi Pratama')
  await page.getByRole('option', { name: 'Create "Rafi Pratama"' }).click()
  if ((await page.getByLabel('Laptop name').inputValue()) !== 'Rafi Pratama - MacBook') problems.push('laptop name not suggested')
  await shot('first-add-laptop')

  await page.route('**/api/keys', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' })
      : route.continue(),
  )
  await button('Create key', dialog()).click()
  await page.getByText('Rafi Pratama was added, but the key could not be created.').waitFor()
  await page.unroute('**/api/keys')
  await button('Create key', dialog()).click()
  await page.getByText('Copy the key now.').waitFor()
  const users = await page.evaluate(async () => (await (await fetch('/api/people')).json()).users.length)
  if (users !== 1) problems.push(`retry left ${users} users`)
  await button('Copy key').click()
  const key = await page.evaluate(() => navigator.clipboard.readText())
  await button('Copy cloud address').click()
  if ((await page.evaluate(() => navigator.clipboard.readText())) !== base) problems.push('cloud address not copied')
  await page.mouse.click(5, 5)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  if (!(await dialog().count())) problems.push('key view closed by outside click or Escape')
  await shot('first-key')
  await button('Done').click()
  await closed()

  const at = new Date().toISOString()
  const id = createHash('sha256').update(['claude_code', 'ai@kantor.example', 's1', 'r1'].join('\n')).digest('hex')
  const sent = await fetch(`${base}/v1/events`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      events: [
        {
          id,
          kind: 'request',
          tool: 'claude_code',
          tool_version: '2.1.162',
          account: 'ai@kantor.example',
          session_id: 's1',
          occurred_at: at,
          request: {
            request_id: 'r1', provider: 'anthropic', model: 'claude-sonnet-5-5', tokens_input: 1200, tokens_output: 300,
            tokens_cache_read: 0, tokens_cache_write: 0, tokens_reasoning: null, cost_usd_estimate: null,
            duration_ms: 2400, ttft_ms: 600, status: 'ok', error: null, attempt: 1, reasoning_effort: null, service_tier: null,
          },
          project: null,
          content: null,
          activity: null,
        },
      ],
    }),
  }).then((r) => r.json())
  console.log('first event', sent.results[0].status)
  await page.goto(base)
  await page.getByRole('link', { name: /Rafi Pratama/ }).first().waitFor()
  console.log('dashboard shows the first data')
} finally {
  await browser?.close()
  server.kill()
}
const unexpected = problems.filter((problem) => !problem.includes('500 (Internal Server Error)'))
console.log(unexpected.length ? unexpected.join('\n') : 'no console errors')

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export type Session = { admin: string | null; csrf: string }

let csrf: string | null = null

async function send(path: string, init?: RequestInit) {
  let response: Response
  try {
    response = await fetch(path, { credentials: 'same-origin', ...init })
  } catch {
    throw new ApiError(0, 'network')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(response.status, body?.error ?? 'internal')
  }
  return response
}

export async function get<T>(path: string) {
  return (await send(path)).json() as Promise<T>
}

export async function getSession() {
  const session = await get<Session>('/api/session')
  csrf = session.csrf
  return session
}

async function write(method: 'POST' | 'DELETE', path: string, body?: unknown, retried = false): Promise<Response> {
  if (csrf === null) await getSession()
  try {
    return await send(path, {
      method,
      headers: { 'content-type': 'application/json', 'x-csrf-token': csrf ?? '' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (!retried && error instanceof ApiError && error.code === 'bad_csrf') {
      csrf = null
      return write(method, path, body, true)
    }
    throw error
  }
}

export async function post(path: string, body?: unknown) {
  const response = await write('POST', path, body)
  if (path === '/api/login' || path === '/api/logout') csrf = null
  return response
}

export function del(path: string, body?: unknown) {
  return write('DELETE', path, body)
}

const messages: Record<string, string> = {
  bad_request: 'Some input is not valid. Check it and try again.',
  confirm_mismatch: 'The account you typed does not match. Nothing was deleted.',
  unauthenticated: 'Your session has ended. Sign in again.',
  wrong_login: 'Wrong username or password.',
  bad_csrf: 'This page is out of date. Reload it and try again.',
  not_found: 'That data was not found.',
  conflict: 'That already exists.',
  too_many_attempts: 'Too many attempts. Try again in 15 minutes.',
  network: 'Cannot reach the server. Check the connection and try again.',
  internal: 'The server has a problem. Try again.',
}

export function errorMessage(error: unknown) {
  const code = error instanceof ApiError ? error.code : 'internal'
  return messages[code] ?? messages.internal!
}

export type Tool = { id: string; name: string; supported: boolean }
export type Named = { id: number; name: string }
export type Options = { tools: Tool[]; teams: Named[]; users: Named[]; accounts: string[]; projects: string[] }

type Tokens = { tokens_input: number | null; tokens_output: number | null }
type AllTokens = Tokens & {
  tokens_cache_read: number | null
  tokens_cache_write: number | null
  tokens_reasoning: number | null
}

export type AccountUsage = AllTokens & {
  tool: string
  account: string
  user_id: number
  user: string
  requests: number | null
  cost_usd_estimate: number | null
}

export type DailyUsage = AllTokens & {
  day: string
  user_id: number
  user: string
  active_seconds: number | null
  sessions: number | null
  lines_added: number | null
  lines_removed: number | null
  commits: number | null
  pull_requests: number | null
  projects: string[] | null
  cost_usd_estimate: number | null
}

export type SessionRow = Tokens & {
  key_id: number
  tool: string
  session_id: string
  started_at: string
  last_active_at: string
  user: string
  account: string
  projects: string[] | null
  models: string[] | null
  requests: number | null
  cost_usd_estimate: number | null
}

export type ToolCall = {
  name: string | null
  success: boolean | null
  duration_ms: number | null
  input: unknown
  output: unknown
}

export type SessionRequest = AllTokens & {
  occurred_at: string
  account: string | null
  user: string | null
  tool_version: string | null
  request_id: string | null
  provider: string | null
  model: string | null
  status: string | null
  error: string | null
  attempt: number | null
  cost_usd_estimate: number | null
  duration_ms: number | null
  ttft_ms: number | null
  reasoning_effort: string | null
  service_tier: string | null
  project: string | null
  path: string | null
  repo: string | null
  branch: string | null
  prompt: string | null
  response: string | null
  tools: ToolCall[] | null
}

export type Activity = { occurred_at: string; account: string | null; metric: string; value: number | null }
export type SessionDetail = { tool: string; session_id: string; requests: SessionRequest[]; activity: Activity[] }

export type Account = { id: number; tool: string; account: string; active: boolean; registered_at: string }
export type People = { teams: Named[]; users: { id: number; name: string; team_id: number | null }[] }
export type Key = {
  id: number
  user_id: number
  user: string
  name: string
  created_at: string
  revoked_at: string | null
  last_data_at: string | null
}
export type AuditRow = { at: string; admin: string; action: string; target: string }

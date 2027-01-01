export type Tool = { id: string; name: string; supported: boolean };
export type Named = { id: number; name: string };
export type Options = {
  tools: Tool[];
  teams: Named[];
  users: Named[];
  accounts: string[];
  projects: string[];
};

export type Rows<T> = { rows: T[] };

type Tokens = { tokens_input: number | null; tokens_output: number | null };
type AllTokens = Tokens & {
  tokens_cache_read: number | null;
  tokens_cache_write: number | null;
  tokens_reasoning: number | null;
};

export type AccountUsage = AllTokens & {
  tool: string;
  account: string;
  user_id: number;
  user: string;
  requests: number | null;
  cost_usd_estimate: number | null;
};

export type DailyUsage = AllTokens & {
  day: string;
  user_id: number;
  user: string;
  active_seconds: number | null;
  sessions: number | null;
  lines_added: number | null;
  lines_removed: number | null;
  commits: number | null;
  pull_requests: number | null;
  projects: string[] | null;
  cost_usd_estimate: number | null;
};

export type SessionRow = Tokens & {
  key_id: number;
  tool: string;
  session_id: string;
  started_at: string;
  last_active_at: string;
  user: string;
  account: string;
  projects: string[] | null;
  models: string[] | null;
  requests: number | null;
  cost_usd_estimate: number | null;
};

export type ToolCall = {
  name: string | null;
  success: boolean | null;
  duration_ms: number | null;
  input: unknown;
  output: unknown;
};

export type SessionRequest = AllTokens & {
  occurred_at: string;
  account: string | null;
  user: string | null;
  tool_version: string | null;
  request_id: string | null;
  prompt_id: string | null;
  provider: string | null;
  model: string | null;
  status: string | null;
  error: string | null;
  attempt: number | null;
  cost_usd_estimate: number | null;
  duration_ms: number | null;
  ttft_ms: number | null;
  reasoning_effort: string | null;
  service_tier: string | null;
  project: string | null;
  path: string | null;
  repo: string | null;
  branch: string | null;
  prompt: string | null;
  response: string | null;
  tools: ToolCall[] | null;
};

export type Activity = {
  occurred_at: string;
  account: string | null;
  metric: string;
  value: number | null;
};

export type SessionDetail = {
  tool: string;
  session_id: string;
  requests: SessionRequest[];
  activity: Activity[];
};

export type Quota = { window: string; used_percent: number; resets_at: string | null };
export type Account = {
  id: number;
  tool: string;
  account: string;
  active: boolean;
  registered_at: string;
  quota: Quota[] | null;
  quota_at: string | null;
};

export type User = { id: number; name: string; team_id: number | null };
export type People = { teams: Named[]; users: User[] };

export type Key = {
  id: number;
  user_id: number;
  user: string;
  name: string;
  created_at: string;
  revoked_at: string | null;
  last_data_at: string | null;
};

export type AuditRow = { at: string; admin: string; action: string; target: string };

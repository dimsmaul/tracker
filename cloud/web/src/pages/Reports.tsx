import { useNavigate } from 'react-router'
import { ExportButton, NOTE, NoUsage, ReportFilters, useFilterQuery } from '@/components/report'
import { Amount, Clip, DataTable, HeaderAction, PageNote,Person, rowsOf, Value, type Column } from '@/components/shared'
import { useIsNarrow } from '@/hooks/use-mobile'
import type { DailyUsage, SessionRow } from '@/lib/api'
import { withFilters } from '@/lib/filters'
import { day, duration, num, sum, usd, when } from '@/lib/format'
import { useApi, useToolName } from '@/lib/queries'
import { tokens } from '@/lib/tokens'

const list = (items: string[] | null) => items?.join(', ')

const text = (items: string[] | null) => (items?.length ? <Clip>{items.join(', ')}</Clip> : <Value>{null}</Value>)

function count<T>(label: string, value: (row: T) => number | null, optional = false): Column<T> {
  return {
    label,
    num: true,
    optional,
    sort: value,
    cell: (row) => <Amount value={value(row)} />,
    total: (rows) => <Amount value={sum(rows.map(value))} />,
  }
}

function plain<T>(label: string, value: (row: T) => number | null, format: (value: number | null) => string | null): Column<T> {
  return {
    label,
    num: true,
    sort: value,
    cell: (row) => <Value>{format(value(row))}</Value>,
    total: (rows) => <Value>{format(sum(rows.map(value)))}</Value>,
  }
}

const split = (rows: DailyUsage[]) => {
  const { direct, cache } = tokens(rows)
  return (
    <>
      <span>Input + output {num(direct) ?? 'not available'}</span>
      <span>Cache {num(cache) ?? 'not available'}</span>
    </>
  )
}

const daily: Column<DailyUsage>[] = [
  { label: 'Person', sort: (row) => row.user, cell: (row) => <Person name={row.user} /> },
  plain('Active time', (row) => row.active_seconds, duration),
  plain('Sessions', (row) => row.sessions, num),
  {
    label: 'Total tokens',
    num: true,
    sort: (row) => tokens([row]).total,
    cell: (row) => <Amount value={tokens([row]).total} detail={split([row])} />,
    total: (rows) => <Amount value={tokens(rows).total} detail={split(rows)} />,
  },
  plain('Estimated cost', (row) => row.cost_usd_estimate, usd),
  count('Input + output', (row) => tokens([row]).direct, true),
  count('Cache', (row) => tokens([row]).cache, true),
  { label: 'Projects', optional: true, cell: (row) => text(row.projects) },
  count('Tokens in', (row) => row.tokens_input, true),
  count('Tokens out', (row) => row.tokens_output, true),
  count('Cache read', (row) => row.tokens_cache_read, true),
  count('Cache write', (row) => row.tokens_cache_write, true),
  count('Reasoning tokens', (row) => row.tokens_reasoning, true),
  count('Lines added', (row) => row.lines_added, true),
  count('Lines removed', (row) => row.lines_removed, true),
  count('Commits', (row) => row.commits, true),
  count('Pull requests', (row) => row.pull_requests, true),
]

export function Daily() {
  const query = useFilterQuery()
  const report = useApi<{ rows: DailyUsage[] }>(withFilters('/api/reports/daily', query))
  return (
    <>
      <PageNote>How active each person was, day by day.</PageNote>
      <HeaderAction>
        <ExportButton kind="daily" />
      </HeaderAction>
      <DataTable
        caption="Daily usage by person"
        query={rowsOf(report)}
        columns={daily}
        rowKey={(row) => `${row.day}|${row.user_id}`}
        search={(row) => `${row.user} ${day(row.day)} ${list(row.projects) ?? ''}`}
        group={{ by: (row) => row.day, label: day }}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={NOTE}
      />
    </>
  )
}

export function Sessions() {
  const query = useFilterQuery()
  const toolName = useToolName()
  const navigate = useNavigate()
  const narrow = useIsNarrow()
  const report = useApi<{ rows: SessionRow[] }>(withFilters('/api/reports/sessions', query))
  const columns: Column<SessionRow>[] = [
    { label: 'Started', sort: (row) => row.started_at, cell: (row) => <span className="font-medium">{when(row.started_at)}</span> },
    { label: 'Person', sort: (row) => row.user, cell: (row) => <Person name={row.user} className="max-w-24 @4xl/main:max-w-32" /> },
    { label: 'Tool', optional: narrow, sort: (row) => toolName(row.tool), cell: (row) => toolName(row.tool) },
    { label: 'Account', sort: (row) => row.account, cell: (row) => <Clip className="max-w-28 @4xl/main:max-w-40">{row.account}</Clip> },
    count('Requests', (row) => row.requests, narrow),
    count('Input + output', (row) => tokens([row]).direct),
    { label: 'Estimated cost', num: true, sort: (row) => row.cost_usd_estimate, cell: (row) => <Value>{usd(row.cost_usd_estimate)}</Value> },
    count('Tokens in', (row) => row.tokens_input, true),
    count('Tokens out', (row) => row.tokens_output, true),
    { label: 'Last active', optional: true, cell: (row) => <Value>{when(row.last_active_at)}</Value> },
    { label: 'Projects', optional: true, cell: (row) => text(row.projects) },
    { label: 'Models', optional: true, cell: (row) => text(row.models) },
    { label: 'Session ID', optional: true, cell: (row) => <Clip>{row.session_id}</Clip> },
  ]
  return (
    <>
      <PageNote>Each work session. Cache tokens are shown inside a session, not in this list.</PageNote>
      <HeaderAction>
        <ExportButton kind="sessions" />
      </HeaderAction>
      <DataTable
        caption="Sessions"
        query={rowsOf(report)}
        columns={columns}
        rowKey={(row) => `${row.key_id}|${row.tool}|${row.session_id}`}
        onRow={(row) =>
          void navigate(`/sessions/detail?${new URLSearchParams({ key: String(row.key_id), tool: row.tool, session: row.session_id })}`)
        }
        search={(row) => `${row.user} ${row.account} ${toolName(row.tool)} ${list(row.projects) ?? ''} ${row.session_id}`}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={NOTE}
      />
    </>
  )
}

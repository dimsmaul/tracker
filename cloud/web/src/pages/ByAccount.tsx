import { useNavigate, useSearchParams } from 'react-router'
import { SectionCards, SplitChart, usageFigures } from '@/components/figures'
import { ExportButton, NOTE, NoUsage, ReportFilters, useFilterQuery } from '@/components/report'
import { Amount, Clip, DataTable, HeaderAction, PageNote,Person, rowsOf, Value, type Column } from '@/components/shared'
import { useIsNarrow } from '@/hooks/use-mobile'
import type { AccountUsage, DailyUsage } from '@/lib/api'
import { withFilters } from '@/lib/filters'
import { usd } from '@/lib/format'
import { useApi, useToolName } from '@/lib/queries'
import { tokens } from '@/lib/tokens'

export default function ByAccount() {
  const query = useFilterQuery()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toolName = useToolName()
  const narrow = useIsNarrow()
  const accounts = useApi<{ rows: AccountUsage[] }>(withFilters('/api/reports/accounts', query), undefined, undefined, true)
  const daily = useApi<{ rows: DailyUsage[] }>(withFilters('/api/reports/daily', query), undefined, undefined, true)
  const rows = accounts.data?.rows ?? []

  const open = (row: AccountUsage) => {
    const next = new URLSearchParams(params)
    next.set('user', String(row.user_id))
    next.set('account', row.account)
    next.set('tool', row.tool)
    void navigate(`/sessions?${next}`)
  }

  const count = (label: string, value: (row: AccountUsage) => number | null, optional = false): Column<AccountUsage> => ({
    label,
    num: true,
    optional,
    sort: value,
    cell: (row) => <Amount value={value(row)} />,
  })

  const columns: Column<AccountUsage>[] = [
    { label: 'Person', sort: (row) => row.user, cell: (row) => <Person name={row.user} /> },
    { label: 'Account', sort: (row) => row.account, cell: (row) => <Clip className="max-w-36 @4xl/main:max-w-64">{row.account}</Clip> },
    { label: 'Tool', sort: (row) => toolName(row.tool), cell: (row) => toolName(row.tool) },
    count('Requests', (row) => row.requests, narrow),
    count('Total tokens', (row) => tokens([row]).total),
    { label: 'Estimated cost', num: true, sort: (row) => row.cost_usd_estimate, cell: (row) => <Value>{usd(row.cost_usd_estimate)}</Value> },
    count('Input + output', (row) => tokens([row]).direct, true),
    count('Cache', (row) => tokens([row]).cache, true),
    count('Tokens in', (row) => row.tokens_input, true),
    count('Tokens out', (row) => row.tokens_output, true),
    count('Cache read', (row) => row.tokens_cache_read, true),
    count('Cache write', (row) => row.tokens_cache_write, true),
    count('Reasoning tokens', (row) => row.tokens_reasoning, true),
  ]

  const figures = usageFigures(rows)
  const period = new URLSearchParams(query)

  return (
    <>
      <PageNote>What each person used on each office account.</PageNote>
      <HeaderAction>
        <ExportButton kind="accounts" />
      </HeaderAction>
      {rows.length > 0 && <SectionCards figures={[figures.tokens, figures.cost, figures.requests, figures.people]} />}
      <DataTable
        caption="Usage by account"
        query={rowsOf(accounts)}
        columns={columns}
        rowKey={(row) => `${row.tool}|${row.account}|${row.user_id}`}
        onRow={open}
        search={(row) => `${row.user} ${row.account} ${toolName(row.tool)}`}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={NOTE}
      />
      {rows.length > 0 && <SplitChart query={daily} from={period.get('from')} to={period.get('to')} />}
    </>
  )
}

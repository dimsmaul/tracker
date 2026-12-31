import { useQueries } from '@tanstack/react-query'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DateRange } from '@/components/date-range'
import { SectionCards, ToolChart, usageFigures } from '@/components/figures'
import { NOTE } from '@/components/report'
import { Amount, HeaderAction, Load, PersonAvatar } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { get, type AccountUsage, type DailyUsage, type Key } from '@/lib/api'
import { previousRange, range } from '@/lib/filters'
import { isQuiet, when } from '@/lib/format'
import { useApi, useOptions, useToolName } from '@/lib/queries'
import { tokens } from '@/lib/tokens'

const ROW = 'flex h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-muted'

type Top = { id: string; name: string; note?: string; total: number | null; to: string }

function top(rows: AccountUsage[], key: (row: AccountUsage) => string, build: (row: AccountUsage) => Omit<Top, 'id' | 'total'>) {
  const groups = new Map<string, AccountUsage[]>()
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row])
  return [...groups]
    .map(([id, group]) => ({ id, ...build(group[0]!), total: tokens(group).total }))
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1))
    .slice(0, 5)
}

function ListCard({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <Card className="min-w-0 gap-2 py-4">
      <CardHeader className="grid-rows-1 items-center px-4">
        <CardTitle>{title}</CardTitle>
        <CardAction className="row-span-1 -mr-2.5 self-center">
          <Button asChild variant="ghost" size="sm">
            <Link to={to}>
              View all
              <ArrowRight />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2">{children}</CardContent>
    </Card>
  )
}

const Quiet = ({ children }: { children: string }) => <p className="px-2 py-3 text-sm text-muted-foreground">{children}</p>

function TopList({ items, avatar }: { items: Top[]; avatar?: boolean }) {
  if (items.length === 0) return <Quiet>No usage in this period.</Quiet>
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <Link to={item.to} className={ROW}>
            {avatar && <PersonAvatar name={item.name} />}
            <span className="min-w-0 flex-1 leading-tight" title={item.name}>
              <span className="block truncate font-medium">{item.name}</span>
              {item.note && <span className="block truncate text-xs text-muted-foreground">{item.note}</span>}
            </span>
            <span className="shrink-0 tabular-nums">
              <Amount value={item.total} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Attention({ keys }: { keys: Key[] }) {
  const live = keys.filter((key) => !key.revoked_at)
  const quiet = live.filter((key) => isQuiet(key.last_data_at))
  if (live.length === 0) return <Quiet>No laptops added yet.</Quiet>
  if (quiet.length === 0) return <Quiet>All laptops sent data in the last 24 hours.</Quiet>
  return (
    <ul>
      {quiet.slice(0, 5).map((key) => (
        <li key={key.id}>
          <Link to={`/people?person=${key.user_id}`} className={ROW}>
            <TriangleAlert className="size-4 shrink-0 text-destructive" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-medium">{key.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {key.user} · {key.last_data_at ? `last data ${when(key.last_data_at)}` : 'No data yet'}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function Dashboard() {
  const [params, setParams] = useSearchParams()
  const toolName = useToolName()
  const fallback = range(7)
  const from = params.get('from') ?? fallback.from
  const to = params.get('to') ?? fallback.to
  const period = new URLSearchParams({ from, to }).toString()
  const accounts = useApi<{ rows: AccountUsage[] }>(`/api/reports/accounts?${period}`)
  const previous = useApi<{ rows: AccountUsage[] }>(`/api/reports/accounts?${new URLSearchParams(previousRange(from, to))}`)
  const keys = useApi<{ rows: Key[] }>('/api/keys')
  const supported = (useOptions().data?.tools ?? []).filter((tool) => tool.supported)
  const daily = useQueries({
    queries: supported.map((tool) => {
      const path = `/api/reports/daily?${period}&tool=${tool.id}`
      return { queryKey: [path], queryFn: () => get<{ rows: DailyUsage[] }>(path) }
    }),
  })

  return (
    <>
      <HeaderAction>
        <DateRange from={from} to={to} onChange={(value) => setParams(value, { replace: true })} />
      </HeaderAction>
      <Load query={accounts}>
        {({ rows }) => {
          const figures = usageFigures(rows, previous.data?.rows)
          const live = keys.data?.rows.filter((key) => !key.revoked_at)
          return (
            <SectionCards
              figures={[
                { ...figures.tokens, to: `/reports/accounts?${period}` },
                { ...figures.cost, to: `/reports/accounts?${period}` },
                { ...figures.people, to: `/reports/daily?${period}` },
                {
                  label: 'Laptops reporting',
                  value: live ? `${live.filter((key) => !isQuiet(key.last_data_at)).length} of ${live.length}` : null,
                  note: 'Sent data in the last 24 hours',
                  to: '/people',
                },
              ]}
            />
          )
        }}
      </Load>
      <ToolChart from={from} to={to} tools={supported.map((tool, index) => ({ id: tool.id, name: tool.name, query: daily[index]! }))} />
      <div className="grid gap-4 @4xl/main:grid-cols-3">
        <ListCard title="Top people" to={`/reports/accounts?${period}`}>
          <Load query={accounts}>
            {({ rows }) => (
              <TopList
                avatar
                items={top(
                  rows,
                  (row) => String(row.user_id),
                  (row) => ({ name: row.user, to: `/reports/accounts?${period}&user=${row.user_id}` }),
                )}
              />
            )}
          </Load>
        </ListCard>
        <ListCard title="Top accounts" to={`/reports/accounts?${period}`}>
          <Load query={accounts}>
            {({ rows }) => (
              <TopList
                items={top(
                  rows,
                  (row) => `${row.tool}|${row.account}`,
                  (row) => ({
                    name: row.account,
                    note: toolName(row.tool),
                    to: `/reports/accounts?${new URLSearchParams({ from, to, account: row.account, tool: row.tool })}`,
                  }),
                )}
              />
            )}
          </Load>
        </ListCard>
        <ListCard title="Needs attention" to="/people">
          <Load query={keys}>{({ rows }) => <Attention keys={rows} />}</Load>
        </ListCard>
      </div>
      <p className="text-xs text-muted-foreground">{NOTE}</p>
    </>
  )
}

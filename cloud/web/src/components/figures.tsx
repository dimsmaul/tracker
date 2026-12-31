import { TrendingDown, TrendingUp } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Amount, Hint, Load, Loading, Value, type Query } from '@/components/shared'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import type { AccountUsage, DailyUsage } from '@/lib/api'
import { compact, num, sum, usd } from '@/lib/format'
import { byDay, tokens } from '@/lib/tokens'

const TokenChart = lazy(() => import('./TokenChart'))

export type Figure = { label: string; value: ReactNode; change?: [number | null | undefined, number | null | undefined]; note: string; to?: string }

function measure(rows: AccountUsage[]) {
  if (rows.length === 0) return { split: { total: 0, direct: 0, cache: 0 }, cost: 0, requests: 0, people: 0 }
  return {
    split: tokens(rows),
    cost: sum(rows.map((row) => row.cost_usd_estimate)),
    requests: sum(rows.map((row) => row.requests)),
    people: new Set(rows.map((row) => row.user_id)).size,
  }
}

function money(value: number | null) {
  if (value === null || value < 1000) return usd(value)
  return (
    <Hint text={usd(value)}>
      <span className="relative z-10">US${compact(value)}</span>
    </Hint>
  )
}

export function usageFigures(rows: AccountUsage[], previous?: AccountUsage[]) {
  const now = measure(rows)
  const before = previous && measure(previous)
  const missing = now.cost !== null && rows.some((row) => row.cost_usd_estimate === null)
  return {
    tokens: {
      label: 'Total tokens',
      value: now.split.total === null ? null : <span className="relative z-10"><Amount value={now.split.total} /></span>,
      change: [now.split.total, before?.split.total],
      note: `Input + output ${now.split.direct === null ? 'not available' : compact(now.split.direct)} · Cache ${now.split.cache === null ? 'not available' : compact(now.split.cache)}`,
    },
    cost: {
      label: 'Estimated cost',
      value: money(now.cost),
      change: [now.cost, before?.cost],
      note: missing ? 'Some costs are not available' : 'Estimated from reported usage',
    },
    requests: { label: 'Requests', value: num(now.requests), change: [now.requests, before?.requests], note: 'Sent to the AI tools' },
    people: { label: 'Active people', value: num(now.people), change: [now.people, before?.people], note: 'People with data in this period' },
  } satisfies Record<string, Figure>
}

export function SectionCards({ figures }: { figures: Figure[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 @md/main:grid-cols-2 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs @4xl/main:grid-cols-4 dark:*:data-[slot=card]:bg-card">
      {figures.map(({ label, value, change, note, to }) => {
        const [current, past] = change ?? []
        const percent = current != null && past ? Math.round(((current - past) / past) * 100) : null
        const Trend = percent !== null && percent < 0 ? TrendingDown : TrendingUp
        return (
          <Card key={label} className="@container/card relative min-w-0 gap-2 py-4">
            <CardHeader className="px-4">
              <CardDescription>
                {to ? (
                  <Link to={to} className="after:absolute after:inset-0 after:rounded-xl">
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                <Value>{value}</Value>
              </CardTitle>
              {percent !== null && (
                <CardAction>
                  <Badge variant="outline" aria-label={`${percent}% compared with the previous period`}>
                    <Trend />
                    {percent > 0 && '+'}
                    {percent}%
                  </Badge>
                </CardAction>
              )}
            </CardHeader>
            <CardFooter className="px-4 text-xs text-muted-foreground tabular-nums">{note}</CardFooter>
          </Card>
        )
      })}
    </div>
  )
}

type Daily = Query<{ rows: DailyUsage[] }>

function ChartCard({ description, children }: { description: string; children: ReactNode }) {
  return (
    <Card className="@container/card gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Tokens per day</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-4">{children}</CardContent>
    </Card>
  )
}

const Nothing = () => <p className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">No usage in this period</p>

export function SplitChart({ query, from, to }: { query: Daily; from: string | null; to: string | null }) {
  return (
    <ChartCard description="Input + output and cache, by day in WIB">
      <Load query={query}>
        {({ rows }) => {
          if (rows.length === 0) return <Nothing />
          const found = rows.map((row) => row.day).sort()
          const data = byDay(rows, from ?? found[0]!, to ?? found[found.length - 1]!)
          return (
            <Suspense fallback={<Loading rows={3} />}>
              <TokenChart
                data={data}
                series={[
                  { key: 'direct', label: 'Input + output', color: 'var(--color-blue-600)' },
                  { key: 'cache', label: 'Cache', color: 'var(--color-blue-300)' },
                ]}
              />
            </Suspense>
          )
        }}
      </Load>
    </ChartCard>
  )
}

const COLORS = ['var(--color-blue-600)', 'var(--color-blue-300)', 'var(--color-blue-800)', 'var(--color-blue-400)']

export function ToolChart({ from, to, tools }: { from: string; to: string; tools: { id: string; name: string; query: Daily }[] }) {
  const failed = tools.find((tool) => tool.query.error)
  const ready = tools.length > 0 && tools.every((tool) => tool.query.data)
  const used = tools.filter((tool) => tool.query.data && tool.query.data.rows.length > 0)
  const perTool = used.map((tool) => ({ id: tool.id, days: byDay(tool.query.data!.rows, from, to) }))
  const data = byDay(used.flatMap((tool) => tool.query.data!.rows), from, to).map(({ day, total }, index) => {
    const point: { day: string; total: number | null; [tool: string]: string | number | null } = { day, total }
    for (const tool of perTool) point[tool.id] = tool.days[index]!.total
    return point
  })
  return (
    <ChartCard description="By tool, input + output + cache, by day in WIB">
      {failed ? (
        <Load query={failed.query}>{() => null}</Load>
      ) : !ready ? (
        <Loading rows={4} />
      ) : used.length === 0 ? (
        <Nothing />
      ) : (
        <Suspense fallback={<Loading rows={4} />}>
          <TokenChart data={data} series={used.map((tool, index) => ({ key: tool.id, label: tool.name, color: COLORS[index % COLORS.length]! }))} />
        </Suspense>
      )}
    </ChartCard>
  )
}

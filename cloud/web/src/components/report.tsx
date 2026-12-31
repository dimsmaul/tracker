import { CalendarSearch, Download, LayoutDashboard, ListFilter, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Combobox } from '@/components/combobox'
import { DateRange } from '@/components/date-range'
import { Empty } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useIsMobile } from '@/hooks/use-mobile'
import type { Account, People } from '@/lib/api'
import { filterQuery, range } from '@/lib/filters'
import { useApi, useOptions, useToolName } from '@/lib/queries'

export const NOTE = 'Data comes from employee laptops and is supporting evidence.'

function effective(params: URLSearchParams) {
  const result = new URLSearchParams(params)
  if (!result.get('from') && !result.get('to')) {
    const { from, to } = range(7)
    result.set('from', from)
    result.set('to', to)
  }
  return result
}

export function useFilterQuery() {
  const [params] = useSearchParams()
  return filterQuery(effective(params))
}

export function NoUsage() {
  const [params, setParams] = useSearchParams()
  const filtered = filterQuery(params) !== ''
  return (
    <Empty
      icon={CalendarSearch}
      title={filtered ? 'Nothing matches these filters' : 'No usage in the last 7 days'}
      action={
        <>
          <Button onClick={() => setParams(filtered ? {} : range(30), { replace: true })}>
            {filtered ? <RotateCcw /> : <CalendarSearch />}
            {filtered ? 'Clear filters' : 'Show 30 days'}
          </Button>
          <Button asChild variant="outline">
            <Link to="/">
              <LayoutDashboard />
              Go to Dashboard
            </Link>
          </Button>
        </>
      }
    >
      {filtered ? 'Clear the filters to see more.' : 'Pick a longer period.'}
    </Empty>
  )
}

export function ExportButton({ kind }: { kind: 'accounts' | 'daily' | 'sessions' }) {
  const query = useFilterQuery()
  return (
    <Button asChild variant="outline" size="sm">
      <a href={`/api/reports/export.csv?kind=${kind}&${query}`} download>
        <Download />
        Export CSV
      </a>
    </Button>
  )
}

export function ReportFilters() {
  const [params, setParams] = useSearchParams()
  const options = useOptions()
  const people = useApi<People>('/api/people')
  const accounts = useApi<{ rows: Account[] }>('/api/accounts')
  const toolName = useToolName()
  const mobile = useIsMobile()
  const [drawer, setDrawer] = useState(false)
  const shown = effective(params)
  const data = options.data

  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(shown)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  const teamOf = (id: number) => {
    const team = people.data?.users.find((user) => user.id === id)?.team_id
    return people.data?.teams.find((item) => item.id === team)?.name ?? 'No team'
  }
  const toolsOf = (account: string) =>
    [...new Set((accounts.data?.rows ?? []).filter((row) => row.account === account).map((row) => toolName(row.tool)))].join(', ')

  const facet = (key: string, label: string, clear: string, items: { value: string; label: string; note?: string }[]) => (
    <Combobox
      key={key}
      facet
      label={label}
      clearLabel={clear}
      value={params.get(key) ?? ''}
      options={items}
      onChange={(value) => change({ [key]: value })}
      loading={options.isPending}
      error={options.error}
      retry={() => void options.refetch()}
    />
  )

  const controls = (
    <>
      {facet(
        'user',
        'Person',
        'All people',
        (data?.users ?? []).map((user) => ({ value: String(user.id), label: user.name, note: teamOf(user.id) })),
      )}
      <Select value={params.get('tool') ?? 'all'} onValueChange={(value) => change({ tool: value === 'all' ? '' : value })}>
        <SelectTrigger size="sm" aria-label="Tool" className="min-w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="all">All tools</SelectItem>
          {(data?.tools ?? [])
            .filter((t) => t.supported)
            .map((t) => (
              <SelectItem key={t.id} value={t.id}>
                <span className="flex size-5 items-center justify-center rounded-sm bg-secondary text-xs font-medium">{t.name[0]}</span>
                {t.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      {facet('team', 'Team', 'All teams', (data?.teams ?? []).map((t) => ({ value: String(t.id), label: t.name })))}
      {facet(
        'account',
        'Account',
        'All accounts',
        (data?.accounts ?? []).map((account) => ({ value: account, label: account, note: toolsOf(account) || undefined })),
      )}
      {facet('project', 'Project', 'All projects', (data?.projects ?? []).map((p) => ({ value: p, label: p })))}
    </>
  )

  const set = ['user', 'team', 'account', 'tool', 'project'].filter((key) => params.get(key)).length

  return (
    <>
      <DateRange from={shown.get('from') ?? ''} to={shown.get('to') ?? ''} onChange={change} />
      {mobile ? (
        <Button variant="outline" size="sm" onClick={() => setDrawer(true)}>
          <ListFilter />
          Filters{set > 0 && ` (${set})`}
        </Button>
      ) : (
        controls
      )}
      {filterQuery(params) !== '' && (
        <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
          <RotateCcw />
          Reset
        </Button>
      )}
      <Drawer open={drawer && mobile} onOpenChange={setDrawer}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Filters</DrawerTitle>
            <DrawerDescription>Changes apply right away.</DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-3 px-4 pb-6 *:w-full *:justify-start">
            {controls}
            <Button className="!w-auto self-end !justify-center" onClick={() => setDrawer(false)}>
              Done
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}

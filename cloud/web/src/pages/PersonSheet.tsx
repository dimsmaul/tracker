import { Ban, Check, Laptop, Pencil, Plus } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormBody } from '@/components/form'
import { LaptopBody, resolveTeam, TeamField } from '@/components/setup'
import { Amount, Empty, FormError, Load, PersonAvatar, RowMenu, StatusBadge, Value } from '@/components/shared'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { post, type DailyUsage, type Key, type People, type SessionRow } from '@/lib/api'
import { range } from '@/lib/filters'
import { isQuiet, num, sum, usd, when } from '@/lib/format'
import { useApi, useSave, useToolName } from '@/lib/queries'
import { tokens } from '@/lib/tokens'

export type Panel = { open: boolean; userId: number | null; view: 'detail' | 'edit' | 'laptop' }

type User = People['users'][number]

export function PersonForm({ user, close, back }: { user: User; close: () => void; back?: () => void }) {
  const [name, setName] = useState(user.name)
  const [team, setTeam] = useState(user.team_id ? String(user.team_id) : '')
  const save = useSave(
    async () => post(`/api/users/${user.id}`, { name: name.trim(), team_id: await resolveTeam(team) }),
    () => {
      toast.success('Person updated')
      close()
    },
  )
  return (
    <FormBody
      title="Edit person"
      description="This name appears in the reports."
      back={back}
      onSubmit={() => save.mutate()}
      footer={
        <>
          <Button type="button" variant="outline" onClick={back ?? close}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending || !name.trim()}>
            <Check />
            Save
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel htmlFor="name">Name</FieldLabel>
        <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <TeamField value={team} onChange={setTeam} />
      <FormError error={save.error} />
    </FormBody>
  )
}

function RevokeBody({ item, close }: { item: Key; close: () => void }) {
  const save = useSave(
    () => post(`/api/keys/${item.id}/revoke`),
    () => {
      toast.success('Laptop revoked')
      close()
    },
  )
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Revoke laptop?</AlertDialogTitle>
        <AlertDialogDescription className="break-words">
          {item.name} ({item.user}) can no longer send data. This cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormError error={save.error} />
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={save.isPending} onClick={() => save.mutate()}>
          <Ban />
          Revoke
        </Button>
      </AlertDialogFooter>
    </>
  )
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function Week({ userId, laptops }: { userId: number; laptops: Key[] }) {
  const period = new URLSearchParams(range(7))
  const daily = useApi<{ rows: DailyUsage[] }>(`/api/reports/daily?${period}&user=${userId}`)
  const last = laptops
    .map((key) => key.last_data_at)
    .filter((at) => at !== null)
    .sort()
    .at(-1)
  return (
    <Section title="Last 7 days">
      <Load query={daily} rows={2}>
        {({ rows }) => {
          if (rows.length === 0) {
            return (
              <p className="rounded-lg border p-3 text-sm text-muted-foreground">
                No usage in the last 7 days. {last ? `Last data ${when(last)}.` : 'No data received yet.'}
              </p>
            )
          }
          const figures: [string, ReactNode][] = [
            ['Total tokens', <Amount value={tokens(rows).total} />],
            ['Estimated cost', <Value>{usd(sum(rows.map((row) => row.cost_usd_estimate)))}</Value>],
            ['Sessions', <Value>{num(sum(rows.map((row) => row.sessions)))}</Value>],
            ['Last data', <span className="block text-sm leading-7 text-balance">{when(last) ?? 'No data'}</span>],
          ]
          return (
            <dl className="grid grid-cols-2 gap-2">
              {figures.map(([label, value]) => (
                <div key={label} className="rounded-lg border p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )
        }}
      </Load>
    </Section>
  )
}

function Sessions({ userId }: { userId: number }) {
  const sessions = useApi<{ rows: SessionRow[] }>(`/api/reports/sessions?user=${userId}`)
  const toolName = useToolName()
  return (
    <Section
      title="Latest sessions"
      action={
        <Button asChild variant="link" size="sm" className="px-0">
          <Link to={`/sessions?user=${userId}`}>View all sessions</Link>
        </Button>
      }
    >
      <Load query={sessions} rows={3}>
        {({ rows }) =>
          rows.length === 0 ? (
            <p className="rounded-lg border p-3 text-sm text-muted-foreground">No sessions yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {rows.slice(0, 5).map((row) => (
                <li key={`${row.key_id}|${row.tool}|${row.session_id}`}>
                  <Link
                    to={`/sessions/detail?${new URLSearchParams({ key: String(row.key_id), tool: row.tool, session: row.session_id })}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{when(row.started_at)}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {toolName(row.tool)} · {row.account}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <Amount value={tokens([row]).direct} />
                      <span className="block text-xs text-muted-foreground">in + out</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </Load>
    </Section>
  )
}

function Detail({ user, team, onView }: { user: User; team: string; onView: (view: Panel['view']) => void }) {
  const keys = useApi<{ rows: Key[] }>('/api/keys')
  const [revoke, setRevoke] = useState<{ open: boolean; item: Key | null }>({ open: false, item: null })
  const laptops = (keys.data?.rows ?? []).filter((key) => key.user_id === user.id)
  return (
    <>
      <SheetHeader className="gap-3 border-b p-4 pr-12">
        <div className="flex items-center gap-3">
          <PersonAvatar name={user.name} className="size-10" />
          <div className="min-w-0">
            <SheetTitle className="truncate">{user.name}</SheetTitle>
            <SheetDescription className="truncate">{team}</SheetDescription>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onView('edit')}>
            <Pencil />
            Edit person
          </Button>
          <Button size="sm" onClick={() => onView('laptop')}>
            <Plus />
            Add laptop
          </Button>
        </div>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
        <Week userId={user.id} laptops={laptops} />
        <Section title="Laptops">
          <Load query={keys} rows={2}>
            {() =>
              laptops.length === 0 ? (
                <Empty icon={Laptop} title="No laptop yet">
                  Use "Add laptop".
                </Empty>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {laptops.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <Laptop className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {isQuiet(item.last_data_at)
                            ? `No data${item.last_data_at ? `, last ${when(item.last_data_at)}` : ' yet'}`
                            : `Last data ${when(item.last_data_at)}`}
                        </p>
                      </div>
                      <StatusBadge status={item.revoked_at ? 'revoked' : 'active'} />
                      <div className="flex w-8 justify-end">
                        {!item.revoked_at && (
                          <RowMenu
                            name={item.name}
                            actions={[{ label: 'Revoke', icon: Ban, destructive: true, onSelect: () => setRevoke({ open: true, item }) }]}
                          />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )
            }
          </Load>
        </Section>
        <Sessions userId={user.id} />
      </div>
      <AlertDialog open={revoke.open} onOpenChange={(open) => setRevoke((s) => ({ ...s, open }))}>
        <AlertDialogContent>
          {revoke.item && <RevokeBody item={revoke.item} close={() => setRevoke((s) => ({ ...s, open: false }))} />}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function PersonSheet({ panel, onView, onClose }: { panel: Panel; onView: (view: Panel['view']) => void; onClose: () => void }) {
  const people = useApi<People>('/api/people')
  const locked = useRef(false)
  const user = people.data?.users.find((u) => u.id === panel.userId)
  const team = people.data?.teams.find((t) => t.id === user?.team_id)?.name ?? 'No team'
  const back = () => {
    locked.current = false
    onView('detail')
  }
  const close = () => {
    locked.current = false
    onClose()
  }
  return (
    <Sheet open={panel.open} onOpenChange={(open) => !open && close()}>
      <SheetContent
        className="w-full gap-0 sm:max-w-xl"
        onInteractOutside={(event) => locked.current && event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (locked.current) return event.preventDefault()
          if (panel.view !== 'detail') {
            event.preventDefault()
            back()
          }
        }}
      >
        {!user ? (
          <SheetHeader>
            <SheetTitle>Person</SheetTitle>
            <SheetDescription>{people.data ? 'This person was not found.' : 'Loading'}</SheetDescription>
          </SheetHeader>
        ) : panel.view === 'edit' ? (
          <PersonForm user={user} close={back} back={back} />
        ) : panel.view === 'laptop' ? (
          <LaptopBody userId={user.id} lockedRef={locked} close={back} back={back} />
        ) : (
          <Detail user={user} team={team} onView={onView} />
        )}
      </SheetContent>
    </Sheet>
  )
}

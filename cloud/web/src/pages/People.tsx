import { Laptop, MessagesSquare, Pencil, Plus, UsersRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FORM_DIALOG, FormBody } from '@/components/form'
import { LaptopDialog } from '@/components/setup'
import {
  Clip,
  DataTable,
  Empty,
  FormError,
  HeaderAction,
  PageNote,
  Person,
  RowMenu,
  type Column,
} from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { post, type Key, type Named, type People as PeopleData } from '@/lib/api'
import { isQuiet, when } from '@/lib/format'
import { useApi, useSave } from '@/lib/queries'
import { PersonForm, PersonSheet, type Panel } from './PersonSheet'

type User = PeopleData['users'][number]

function TeamRow({ team }: { team?: Named }) {
  const [name, setName] = useState(team?.name ?? '')
  const save = useSave(
    () => post(team ? `/api/teams/${team.id}` : '/api/teams', { name: name.trim() }),
    () => {
      toast.success(team ? 'Team renamed' : 'Team added')
      if (!team) setName('')
    },
  )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={submit} className="grid gap-1">
      <div className="flex gap-2">
        <Input
          aria-label={team ? `Name of team ${team.name}` : 'New team name'}
          placeholder="New team name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          type="submit"
          variant={team ? 'outline' : 'default'}
          className="w-28"
          disabled={save.isPending || !name.trim() || name.trim() === team?.name}
        >
          {team ? <Pencil /> : <Plus />}
          {team ? 'Rename' : 'Add team'}
        </Button>
      </div>
      <FormError error={save.error} />
    </form>
  )
}

const latest = (laptops: Key[]) =>
  laptops
    .map((k) => k.last_data_at)
    .filter((v) => v !== null)
    .sort()
    .at(-1) ?? null

export default function People() {
  const people = useApi<PeopleData>('/api/people')
  const keys = useApi<{ rows: Key[] }>('/api/keys')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [panel, setPanel] = useState<Panel>(() => ({
    open: params.has('person'),
    userId: Number(params.get('person')) || null,
    view: 'detail',
  }))
  const [laptop, setLaptop] = useState<{ open: boolean; userId?: number }>({ open: false })
  const [editing, setEditing] = useState<{ open: boolean; userId: number | null }>({ open: false, userId: null })
  const [teamsOpen, setTeamsOpen] = useState(false)
  const teams = people.data?.teams ?? []
  const users = people.data?.users ?? []
  const edited = users.find((u) => u.id === editing.userId)
  const laptopsOf = (id: number) => (keys.data?.rows ?? []).filter((k) => k.user_id === id)
  const teamName = (user: User) => teams.find((t) => t.id === user.team_id)?.name
  const active = (id: number) => laptopsOf(id).filter((k) => !k.revoked_at)
  const closeEdit = () => setEditing((s) => ({ ...s, open: false }))

  const columns: Column<User>[] = [
    { label: 'Person', sort: (u) => u.name, cell: (u) => <Person name={u.name} /> },
    {
      label: 'Team',
      sort: (u) => teamName(u) ?? null,
      cell: (u) => {
        const name = teamName(u)
        return name ? <Clip className="max-w-24 @4xl/main:max-w-56">{name}</Clip> : <span className="text-muted-foreground">No team</span>
      },
    },
    {
      label: 'Laptops',
      sort: (u) => active(u.id).length,
      cell: (u) => (
        <span className="block max-w-24 truncate @4xl/main:max-w-80">
          <span className="tabular-nums">{active(u.id).length}</span>
          {active(u.id).length > 0 && <span className="text-muted-foreground"> · {active(u.id).map((k) => k.name).join(', ')}</span>}
        </span>
      ),
    },
    {
      label: 'Last data',
      sort: (u) => latest(laptopsOf(u.id)),
      cell: (u) => {
        const at = latest(laptopsOf(u.id))
        if (!isQuiet(at)) return when(at)
        return <span className="text-muted-foreground">No data{at && `, last ${when(at)}`}</span>
      },
    },
    {
      label: 'Actions',
      action: true,
      cell: (u) => (
        <RowMenu
          name={u.name}
          actions={[
            { label: 'Add laptop', icon: Plus, onSelect: () => setLaptop({ open: true, userId: u.id }) },
            { label: 'Edit person', icon: Pencil, onSelect: () => setEditing({ open: true, userId: u.id }) },
            { label: 'View sessions', icon: MessagesSquare, onSelect: () => void navigate(`/sessions?user=${u.id}`) },
          ]}
        />
      ),
    },
  ]

  const addLaptop = (
    <Button size="sm" onClick={() => setLaptop({ open: true })}>
      <Plus />
      Add laptop
    </Button>
  )

  return (
    <>
      <PageNote>Who uses which laptop. Each laptop sends data with its own key.</PageNote>
      <HeaderAction>
        <Button variant="outline" size="sm" onClick={() => setTeamsOpen(true)}>
          <UsersRound />
          <span className="max-sm:sr-only">Teams</span>
        </Button>
        {addLaptop}
      </HeaderAction>
      <DataTable
        caption="People and laptops"
        query={{
          data: people.data && keys.data ? users : undefined,
          error: people.error ?? keys.error,
          refetch: () => Promise.all([people.refetch(), keys.refetch()]),
        }}
        columns={columns}
        rowKey={(u) => u.id}
        onRow={(u) => setPanel({ open: true, userId: u.id, view: 'detail' })}
        search={(u) => u.name}
        searchLabel="Search by name"
        noMatch="No one matches that name"
        empty={
          <Empty icon={Laptop} title="No laptops yet" action={addLaptop}>
            Add the first laptop and say who uses it.
          </Empty>
        }
      />

      <PersonSheet
        panel={panel}
        onView={(view) => setPanel((s) => ({ ...s, view }))}
        onClose={() => {
          setPanel((s) => ({ ...s, open: false }))
          if (params.has('person')) setParams({}, { replace: true })
        }}
      />
      <LaptopDialog open={laptop.open} userId={laptop.userId} onOpenChange={(open) => setLaptop((s) => ({ ...s, open }))} />
      <Dialog open={editing.open} onOpenChange={(open) => setEditing((s) => ({ ...s, open }))}>
        <DialogContent className={FORM_DIALOG}>
          {edited && <PersonForm user={edited} close={closeEdit} />}
        </DialogContent>
      </Dialog>
      <Dialog open={teamsOpen} onOpenChange={setTeamsOpen}>
        <DialogContent className={FORM_DIALOG}>
          <FormBody
            title="Teams"
            description="Teams let you filter reports. They are optional."
            footer={
              <Button type="button" variant="outline" onClick={() => setTeamsOpen(false)}>
                Close
              </Button>
            }
          >
            <TeamRow />
            {teams.map((team) => (
              <TeamRow key={team.id} team={team} />
            ))}
          </FormBody>
        </DialogContent>
      </Dialog>
    </>
  )
}

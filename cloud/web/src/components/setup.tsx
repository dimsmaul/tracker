import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, KeyRound, Plus, TriangleAlert } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import { toast } from 'sonner'
import { Combobox } from '@/components/combobox'
import { FORM_DIALOG, FormBody } from '@/components/form'
import { FormError } from '@/components/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { errorMessage, get, post, type People, type Tool } from '@/lib/api'
import { useApi, useOptions, useSave } from '@/lib/queries'

type Toggle = { open: boolean; onOpenChange: (open: boolean) => void }

function AccountForm({ tools, close }: { tools: Tool[]; close: () => void }) {
  const [tool, setTool] = useState('')
  const [account, setAccount] = useState('')
  const chosen = tool || (tools.find((t) => t.supported)?.id ?? '')
  const save = useSave(
    () => post('/api/accounts', { tool: chosen, account: account.trim() }),
    () => {
      toast.success('Account added')
      close()
    },
  )
  return (
    <FormBody
      title="Add an AI account"
      description="Choose the tool and enter the office account used to sign in to it."
      onSubmit={() => save.mutate()}
      footer={
        <>
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending || !chosen || !account.trim()}>
            <Plus />
            Add account
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel htmlFor="tool">Tool</FieldLabel>
        <Select value={chosen} onValueChange={setTool}>
          <SelectTrigger id="tool" className="w-full">
            <SelectValue placeholder="Select a tool" />
          </SelectTrigger>
          <SelectContent position="popper">
            {tools.map((t) => (
              <SelectItem key={t.id} value={t.id} disabled={!t.supported} className="*:[span]:last:flex-1">
                <span className="flex size-5 items-center justify-center rounded-sm bg-secondary text-xs font-medium">{t.name[0]}</span>
                {t.name}
                {!t.supported && <span className="ml-auto pl-4 text-xs text-muted-foreground">Not supported yet</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="account">AI account (email or username)</FieldLabel>
        <Input id="account" required maxLength={254} autoComplete="off" value={account} onChange={(e) => setAccount(e.target.value)} />
      </Field>
      <FormError error={save.error} />
    </FormBody>
  )
}

export function AccountDialog({ open, onOpenChange }: Toggle) {
  const tools = useOptions().data?.tools ?? []
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={FORM_DIALOG}>
        <AccountForm tools={tools} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

export async function resolveTeam(value: string) {
  if (!value) return null
  if (!value.startsWith('new:')) return Number(value)
  const name = value.slice(4)
  const find = async () => (await get<People>('/api/people')).teams.find((team) => team.name === name)?.id
  let id = await find()
  if (id === undefined) {
    await post('/api/teams', { name })
    id = await find()
  }
  if (id === undefined) throw new Error('missing team')
  return id
}

export function TeamField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const people = useApi<People>('/api/people')
  const options = (people.data?.teams ?? []).map((team) => ({ value: String(team.id), label: team.name }))
  if (value.startsWith('new:')) options.unshift({ value, label: `${value.slice(4)} (new team)` })
  return (
    <Field>
      <FieldLabel htmlFor="team">Team (optional)</FieldLabel>
      <Combobox
        id="team"
        label="Team"
        placeholder="No team"
        clearLabel="No team"
        value={value}
        options={options}
        onChange={onChange}
        onCreate={(name) => onChange(`new:${name}`)}
        loading={people.isPending}
        error={people.error}
        retry={() => void people.refetch()}
      />
    </Field>
  )
}

function CopyRow({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [status, setStatus] = useState('')
  const copy = () =>
    void navigator.clipboard
      ?.writeText(value)
      .then(() => setStatus('Copied'))
      .catch(() => setStatus('Select and copy it yourself'))
  const copied = status === 'Copied'
  return (
    <div className="grid min-w-0 gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex min-w-0 items-start gap-2">
        <code data-secret={secret || undefined} className="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 text-sm break-all select-all">
          {value}
        </code>
        <Button type="button" variant="outline" aria-label={`Copy ${label.toLowerCase()}`} onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      {status && !copied && <p className="text-sm text-muted-foreground">{status}</p>}
    </div>
  )
}

export function LaptopBody({
  userId,
  lockedRef,
  close,
  back,
}: {
  userId?: number
  lockedRef: RefObject<boolean>
  close: () => void
  back?: () => void
}) {
  const queryClient = useQueryClient()
  const people = useApi<People>('/api/people')
  const [choice, setChoice] = useState(userId ? String(userId) : '')
  const [newName, setNewName] = useState('')
  const [team, setTeam] = useState('')
  const [laptop, setLaptop] = useState<string | null>(null)
  const [added, setAdded] = useState<{ id: number; name: string } | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const before = useRef<Set<number> | null>(null)

  const users = people.data?.users ?? []
  const listed = added && !users.some((u) => u.id === added.id) ? [...users, { ...added, team_id: null }] : users
  const options = listed.map((u) => ({
    value: String(u.id),
    label: u.name,
    note: people.data?.teams.find((t) => t.id === u.team_id)?.name ?? 'No team',
  }))
  if (choice === 'new') options.unshift({ value: 'new', label: newName, note: 'New person' })
  const name = choice === 'new' ? newName.trim() : (listed.find((u) => String(u.id) === choice)?.name ?? '')
  const laptopName = laptop ?? (name ? `${name} - MacBook` : '')

  const create = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      let id = Number(choice)
      if (choice === 'new') {
        if (!before.current) {
          const teamId = await resolveTeam(team)
          const known = new Set((await get<People>('/api/people')).users.map((u) => u.id))
          await post('/api/users', { name, team_id: teamId })
          before.current = known
        }
        const fresh = (await get<People>('/api/people')).users
        const match = fresh.filter((u) => u.name === name && !before.current!.has(u.id)).map((u) => u.id)
        if (match.length === 0) {
          before.current = null
          throw new Error('missing user')
        }
        id = Math.max(...match)
        setAdded({ id, name })
        setChoice(String(id))
      }
      const response = await post('/api/keys', { user_id: id, name: laptopName.trim() })
      const { key } = (await response.json()) as { key: string }
      lockedRef.current = true
      setSecret(key)
    },
    onSettled: () => queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'session' }),
  })

  if (secret) {
    return (
      <FormBody
        title="Connect the laptop"
        description={`Give these two values to ${name}.`}
        footer={
          <Button type="button" onClick={close}>
            <Check />
            Done
          </Button>
        }
      >
        <Alert>
          <TriangleAlert />
          <AlertDescription className="text-foreground">Copy the key now. It will not be shown again.</AlertDescription>
        </Alert>
        <CopyRow label="Key" value={secret} secret />
        <CopyRow label="Cloud address" value={window.location.origin} />
        <div className="grid gap-2">
          <span className="text-sm font-medium">On the laptop, the employee does this</span>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Open AI Usage Tracker on the laptop.</li>
            <li>Paste the cloud address and the key.</li>
            <li>Click Continue, then agree.</li>
          </ol>
        </div>
      </FormBody>
    )
  }

  return (
    <FormBody
      title="Add a laptop"
      description="Say who uses the laptop. You get a key to put on it."
      back={back}
      onSubmit={() => create.mutate()}
      footer={
        <>
          <Button type="button" variant="outline" onClick={back ?? close}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending || !choice || !name || !laptopName.trim()}>
            <KeyRound />
            {create.isPending ? 'Creating...' : 'Create key'}
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel htmlFor="person">Person</FieldLabel>
        <Combobox
          id="person"
          label="Person"
          placeholder="Select or type a new name"
          value={choice}
          options={options}
          onChange={setChoice}
          onCreate={(value) => {
            setNewName(value)
            setChoice('new')
          }}
          loading={people.isPending}
          error={people.error}
          retry={() => void people.refetch()}
        />
      </Field>
      {choice === 'new' && <TeamField value={team} onChange={setTeam} />}
      <Field>
        <FieldLabel htmlFor="laptop">Laptop name</FieldLabel>
        <Input id="laptop" required autoComplete="off" value={laptopName} onChange={(e) => setLaptop(e.target.value)} />
      </Field>
      {create.error && (
        <p role="alert" className="text-sm text-destructive">
          {added && `${added.name} was added, but the key could not be created. `}
          {errorMessage(create.error)}
        </p>
      )}
    </FormBody>
  )
}

export function LaptopDialog({ open, onOpenChange, userId }: Toggle & { userId?: number }) {
  const locked = useRef(false)
  const change = (next: boolean) => {
    if (!next) locked.current = false
    onOpenChange(next)
  }
  const keep = (event: Event) => {
    if (locked.current) event.preventDefault()
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className={FORM_DIALOG} onInteractOutside={keep} onEscapeKeyDown={keep}>
        <LaptopBody userId={userId} lockedRef={locked} close={() => change(false)} />
      </DialogContent>
    </Dialog>
  )
}

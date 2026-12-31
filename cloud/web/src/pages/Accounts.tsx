import { Bot, CirclePause, CirclePlay, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { AccountDialog } from '@/components/setup'
import {
  Clip,
  DataTable,
  Empty,
  FormError,
  HeaderAction,
  PageNote,
  RowMenu,
  rowsOf,
  StatusBadge,
  type Column,
} from '@/components/shared'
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
import { del, post, type Account } from '@/lib/api'
import { when } from '@/lib/format'
import { useApi, useSave, useToolName } from '@/lib/queries'

function DeactivateBody({ account, close }: { account: Account; close: () => void }) {
  const save = useSave(
    () => post(`/api/accounts/${account.id}/active`, { active: false }),
    () => {
      toast.success('Account deactivated')
      close()
    },
  )
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Deactivate account?</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          New usage of {account.account} will no longer be recorded. Existing data is kept.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormError error={save.error} />
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button disabled={save.isPending} onClick={() => save.mutate()}>
          <CirclePause />
          Deactivate
        </Button>
      </AlertDialogFooter>
    </>
  )
}

function DeleteForm({ account, toolName, close }: { account: Account; toolName: string; close: () => void }) {
  const [confirm, setConfirm] = useState('')
  const save = useSave(
    () => del(`/api/accounts/${account.id}`, { confirm }),
    () => {
      toast.success('Account deleted')
      close()
    },
  )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <AlertDialogHeader>
        <AlertDialogTitle>Delete account?</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          All data and chats of <strong>{account.account}</strong> in {toolName} will be removed permanently.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <Field>
        <FieldLabel htmlFor="confirm">Type the account again to confirm</FieldLabel>
        <Input id="confirm" autoComplete="off" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <FormError error={save.error} />
      <AlertDialogFooter>
        <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
        <Button type="submit" variant="destructive" disabled={save.isPending || !confirm.trim()}>
          <Trash2 />
          Delete permanently
        </Button>
      </AlertDialogFooter>
    </form>
  )
}

type Pick = { open: boolean; account: Account | null }
const closed: Pick = { open: false, account: null }

export default function Accounts() {
  const accounts = useApi<{ rows: Account[] }>('/api/accounts')
  const toolName = useToolName()
  const [adding, setAdding] = useState(false)
  const [off, setOff] = useState(closed)
  const [removal, setRemoval] = useState(closed)
  const activate = useSave(
    (id: number) => post(`/api/accounts/${id}/active`, { active: true }),
    () => toast.success('Account activated'),
  )

  const columns: Column<Account>[] = [
    { label: 'Account', sort: (row) => row.account, cell: (row) => <Clip className="max-w-56 font-medium @4xl/main:max-w-96">{row.account}</Clip> },
    { label: 'Tool', sort: (row) => toolName(row.tool), cell: (row) => toolName(row.tool) },
    { label: 'Status', sort: (row) => Number(row.active), cell: (row) => <StatusBadge status={row.active ? 'active' : 'inactive'} /> },
    { label: 'Registered', sort: (row) => row.registered_at, cell: (row) => when(row.registered_at) },
    {
      label: 'Actions',
      action: true,
      cell: (row) => (
        <RowMenu
          name={row.account}
          actions={[
            row.active
              ? { label: 'Deactivate', icon: CirclePause, onSelect: () => setOff({ open: true, account: row }) }
              : { label: 'Activate', icon: CirclePlay, onSelect: () => activate.mutate(row.id), disabled: activate.isPending },
            { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => setRemoval({ open: true, account: row }) },
          ]}
        />
      ),
    },
  ]

  const add = (
    <Button size="sm" onClick={() => setAdding(true)}>
      <Plus />
      Add account
    </Button>
  )

  return (
    <>
      <PageNote>Only accounts listed here are recorded; everything else stays on the employee's laptop.</PageNote>
      <HeaderAction>{add}</HeaderAction>
      <FormError error={activate.error} />
      <DataTable
        caption="AI accounts"
        query={rowsOf(accounts)}
        columns={columns}
        rowKey={(row) => row.id}
        search={(row) => `${row.account} ${toolName(row.tool)}`}
        empty={
          <Empty icon={Bot} title="No AI accounts yet" action={add}>
            Add the office account you want recorded.
          </Empty>
        }
      />

      <AccountDialog open={adding} onOpenChange={setAdding} />
      <AlertDialog open={off.open} onOpenChange={(open) => setOff((s) => ({ ...s, open }))}>
        <AlertDialogContent>
          {off.account && <DeactivateBody account={off.account} close={() => setOff((s) => ({ ...s, open: false }))} />}
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={removal.open} onOpenChange={(open) => setRemoval((s) => ({ ...s, open }))}>
        <AlertDialogContent>
          {removal.account && (
            <DeleteForm
              account={removal.account}
              toolName={toolName(removal.account.tool)}
              close={() => setRemoval((s) => ({ ...s, open: false }))}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

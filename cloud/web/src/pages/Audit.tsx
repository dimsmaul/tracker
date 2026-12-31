import { LayoutDashboard, ScrollText } from 'lucide-react'
import { Link } from 'react-router'
import { Clip, DataTable, Empty, PageNote,rowsOf, type Column } from '@/components/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { AuditRow } from '@/lib/api'
import { when } from '@/lib/format'
import { useApi } from '@/lib/queries'

const ACTIONS: Record<string, string> = {
  login: 'Signed in',
  login_gagal: 'Failed sign-in',
  lihat_chat: 'Viewed chat content',
  akun_daftar: 'Registered an account',
  akun_aktifkan: 'Activated an account',
  akun_nonaktifkan: 'Deactivated an account',
  akun_hapus: 'Deleted an account',
  key_buat: 'Added a laptop',
  key_cabut: 'Revoked a laptop',
  tim_tambah: 'Added a team',
  tim_ubah: 'Edited a team',
  user_tambah: 'Added a person',
  user_ubah: 'Edited a person',
}

const action = (row: AuditRow) => ACTIONS[row.action] ?? row.action

const columns: Column<AuditRow>[] = [
  { label: 'Time', sort: (row) => row.at, cell: (row) => when(row.at) },
  { label: 'Admin', sort: (row) => row.admin, cell: (row) => row.admin },
  { label: 'Action', sort: action, cell: (row) => <Badge variant="outline">{action(row)}</Badge> },
  { label: 'Target', sort: (row) => row.target, cell: (row) => <Clip className="max-w-56 @4xl/main:max-w-md">{row.target}</Clip> },
]

export default function Audit() {
  const audit = useApi<{ rows: AuditRow[] }>('/api/audit')
  const rows = audit.data?.rows
  return (
    <>
      <PageNote>Who did what on this admin site.</PageNote>
      <DataTable
        caption="Audit log"
        query={{ ...rowsOf(audit), data: rows?.map((row, index) => ({ ...row, index })) }}
        columns={columns as Column<AuditRow & { index: number }>[]}
        rowKey={(row) => row.index}
        search={(row) => `${row.admin} ${action(row)} ${row.target}`}
        empty={
          <Empty
            icon={ScrollText}
            title="No entries yet"
            action={
              <Button asChild>
                <Link to="/">
                  <LayoutDashboard />
                  Go to Dashboard
                </Link>
              </Button>
            }
          >
            Actions taken on this admin site appear here.
          </Empty>
        }
      />
    </>
  )
}

import { cn } from 'cn'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Ellipsis,
  Inbox,
  RotateCw,
  Search,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { createContext, Fragment, useContext, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Empty as EmptyBox, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { errorMessage } from '@/lib/api'
import { compact, num, UNKNOWN } from '@/lib/format'

export function Value({ children }: { children: ReactNode }) {
  if (children === null || children === undefined || children === '') {
    return <span className="text-muted-foreground">{UNKNOWN}</span>
  }
  return <>{children}</>
}

export function Hint({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

export function Amount({ value, detail }: { value: number | null; detail?: ReactNode }) {
  if (value === null) return <Value>{null}</Value>
  return (
    <Hint
      text={
        <span className="grid tabular-nums">
          <span>{num(value)}</span>
          {detail}
        </span>
      }
    >
      <span>{compact(value)}</span>
    </Hint>
  )
}

export function Clip({ children, className }: { children: string; className?: string }) {
  return (
    <Hint text={children}>
      <span className={cn('block max-w-56 truncate', className)}>{children}</span>
    </Hint>
  )
}

export function PersonAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
  return (
    <Avatar className={cn('size-6', className)}>
      <AvatarFallback className="rounded-[inherit] text-xs text-foreground">{initials}</AvatarFallback>
    </Avatar>
  )
}

export function Person({ name, className }: { name: string; className?: string }) {
  return (
    <span className="flex items-center gap-2">
      <PersonAvatar name={name} />
      <Clip className={cn('max-w-28 font-medium @4xl/main:max-w-44', className)}>{name}</Clip>
    </span>
  )
}

export const HeaderSlot = createContext<HTMLElement | null>(null)

export function HeaderAction({ children }: { children: ReactNode }) {
  const slot = useContext(HeaderSlot)
  return slot && createPortal(children, slot)
}

export function PageNote({ children }: { children: ReactNode }) {
  return <p className="text-sm break-words text-muted-foreground">{children}</p>
}

export function Empty({
  title,
  icon: Icon = Inbox,
  action,
  children,
}: {
  title: string
  icon?: LucideIcon
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <EmptyBox className="md:p-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {children && <EmptyDescription>{children}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent className="flex-row flex-wrap justify-center">{action}</EmptyContent>}
    </EmptyBox>
  )
}

export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <Alert variant="destructive">
      <TriangleAlert />
      <AlertTitle>{errorMessage(error)}</AlertTitle>
      {retry && (
        <AlertDescription>
          <Button variant="outline" size="sm" className="mt-2 text-foreground" onClick={retry}>
            <RotateCw />
            Try again
          </Button>
        </AlertDescription>
      )}
    </Alert>
  )
}

export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div className="grid w-full gap-2 p-2">
      <span className="sr-only" role="status">
        Loading
      </span>
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className="h-8 w-full" />
      ))}
    </div>
  )
}

export type Query<T> = { data: T | undefined; error: unknown; refetch: () => unknown }

export const rowsOf = <T,>(query: Query<{ rows: T[] }>): Query<T[]> => ({
  data: query.data?.rows,
  error: query.error,
  refetch: query.refetch,
})

export function Load<T>({ query, rows, children }: { query: Query<T>; rows?: number; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>
  if (query.error) return <Failure error={query.error} retry={() => void query.refetch()} />
  return <Loading rows={rows} />
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      {errorMessage(error)}
    </p>
  )
}

const STATUS = {
  active: { label: 'Active', dot: 'bg-green-500' },
  inactive: { label: 'Inactive', dot: 'bg-amber-500' },
  revoked: { label: 'Revoked', dot: 'bg-destructive' },
}

export function StatusBadge({ status }: { status: keyof typeof STATUS }) {
  const { label, dot } = STATUS[status]
  return (
    <Badge variant="outline" className="px-1.5">
      <span className={cn('size-1.5 rounded-full', dot)} />
      {label}
    </Badge>
  )
}

export type Action = {
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

export function RowMenu({ name, actions }: { name: string; actions: Action[] }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground data-[state=open]:bg-muted"
          aria-label={`Actions for ${name}`}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map(({ label, icon: Icon, onSelect, destructive, disabled }) => (
          <DropdownMenuItem key={label} variant={destructive ? 'destructive' : 'default'} disabled={disabled}
            onSelect={() => {
              trigger.current?.focus()
              onSelect()
            }}
          >
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export type Column<T> = {
  label: string
  cell: (row: T) => ReactNode
  sort?: (row: T) => string | number | null
  total?: (rows: T[]) => ReactNode
  num?: boolean
  optional?: boolean
  action?: boolean
}

const SIZES = [20, 50, 100]

function compare(a: string | number | null, b: string | number | null) {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1
  return typeof a === 'string' ? a.localeCompare(String(b)) : a - Number(b)
}

export function DataTable<T>({
  query,
  columns,
  rowKey,
  onRow,
  caption,
  search,
  searchLabel = 'Search',
  noMatch = 'No rows match that search',
  filters,
  group,
  empty,
  footnote,
}: {
  query: Query<T[]>
  columns: Column<T>[]
  rowKey: (row: T) => string | number
  onRow?: (row: T) => void
  caption: string
  search: (row: T) => string
  searchLabel?: string
  noMatch?: string
  filters?: ReactNode
  group?: { by: (row: T) => string; label: (key: string) => string }
  empty: ReactNode
  footnote?: string
}) {
  const [toggled, setToggled] = useState<string[]>([])
  const [menu, setMenu] = useState(false)
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(50)
  const [order, setOrder] = useState<{ label: string; down: boolean } | null>(null)

  const rows = query.data ?? []
  const needle = term.trim().toLowerCase()
  const found = needle ? rows.filter((row) => search(row).toLowerCase().includes(needle)) : rows
  const visible = columns.filter((column) => column.action || Boolean(column.optional) === toggled.includes(column.label))
  const hideable = columns.slice(1).filter((column) => !column.action)
  const sortBy = columns.find((column) => column.label === order?.label)?.sort
  let sorted = sortBy ? [...found].sort((a, b) => compare(sortBy(a), sortBy(b)) * (order!.down ? -1 : 1)) : found
  if (group) sorted = [...sorted].sort((a, b) => group.by(b).localeCompare(group.by(a)))
  const pages = Math.max(1, Math.ceil(sorted.length / size))
  const current = Math.min(page, pages - 1)
  const slice = sorted.slice(current * size, (current + 1) * size)

  const clickable = (row: T) =>
    onRow && {
      tabIndex: 0,
      onClick: () => onRow(row),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        onRow(row)
      },
    }

  const steps = [
    { label: 'First page', icon: ChevronsLeft, to: 0, off: current === 0 },
    { label: 'Previous', icon: ChevronLeft, to: current - 1, off: current === 0 },
    { label: 'Next', icon: ChevronRight, to: current + 1, off: current === pages - 1 },
    { label: 'Last page', icon: ChevronsRight, to: pages - 1, off: current === pages - 1 },
  ]

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <InputGroup className="h-8 w-full sm:w-52">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={term}
            onChange={(event) => {
              setTerm(event.target.value)
              setPage(0)
            }}
          />
        </InputGroup>
        {filters}
        {hideable.length > 0 && (
          <DropdownMenu open={menu} onOpenChange={setMenu}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="ml-auto">
                <Columns3 />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {hideable.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.label}
                  checked={visible.includes(column)}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() =>
                    setToggled(
                      toggled.includes(column.label) ? toggled.filter((label) => label !== column.label) : [...toggled, column.label],
                    )
                  }
                >
                  {column.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="overflow-hidden rounded-lg border *:data-[slot=table-container]:max-h-[calc(100svh-17rem)]">
        {query.data === undefined ? (
          query.error ? (
            <div className="p-4">
              <Failure error={query.error} retry={() => void query.refetch()} />
            </div>
          ) : (
            <Loading />
          )
        ) : rows.length === 0 ? (
          empty
        ) : (
          <Table>
            <TableCaption className="sr-only">{caption}</TableCaption>
            <TableHeader className="sticky top-0 z-10 bg-muted">
              <TableRow>
                {visible.map((column) => {
                  const active = order?.label === column.label
                  const Arrow = !active ? ArrowUpDown : order.down ? ArrowDown : ArrowUp
                  return (
                    <TableHead
                      key={column.label}
                      scope="col"
                      aria-sort={active ? (order.down ? 'descending' : 'ascending') : undefined}
                      className={cn('px-2 @4xl/main:px-3', column.num && 'text-right', column.action && 'w-12')}
                    >
                      {column.sort ? (
                        <button
                          type="button"
                          className={cn('group/sort inline-flex items-center gap-1 rounded-sm align-middle', column.num && 'flex-row-reverse')}
                          onClick={() => {
                            setOrder({ label: column.label, down: active ? !order.down : Boolean(column.num) })
                            setPage(0)
                          }}
                        >
                          {column.label}
                          <Arrow
                            className={cn('size-3.5', !active && 'opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60')}
                          />
                        </button>
                      ) : (
                        <span className={cn(column.action && 'sr-only')}>{column.label}</span>
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {slice.length === 0 && (
                <TableRow>
                  <TableCell colSpan={visible.length} className="h-40">
                    <Empty
                      icon={Search}
                      title={noMatch}
                      action={
                        <Button variant="outline" size="sm" onClick={() => setTerm('')}>
                          Clear search
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              )}
              {slice.map((row, index) => {
                const key = group?.by(row)
                const header = group && (index === 0 || group.by(slice[index - 1]!) !== key)
                const members = header ? found.filter((other) => group.by(other) === key) : []
                return (
                  <Fragment key={rowKey(row)}>
                    {header && (
                      <TableRow data-group className="bg-muted/50 font-medium">
                        {visible.map((column, position) => (
                          <TableCell key={column.label} className={cn('px-2 py-1.5 @4xl/main:px-3', column.num && 'text-right tabular-nums')}>
                            {position === 0 ? group.label(key!) : column.total?.(members)}
                          </TableCell>
                        ))}
                      </TableRow>
                    )}
                    <TableRow
                      className={cn(onRow && 'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring')}
                      {...clickable(row)}
                    >
                      {visible.map((column) => (
                        <TableCell key={column.label} className={cn('h-11 px-2 py-1 @4xl/main:px-3', column.num && 'text-right tabular-nums')}>
                          {column.action ? (
                            <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
                              {column.cell(row)}
                            </div>
                          ) : (
                            column.cell(row)
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{footnote}</p>
        {rows.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-4 text-sm">
            <span className="text-muted-foreground tabular-nums">
              {found.length} {found.length === 1 ? 'row' : 'rows'}
            </span>
            <div className="hidden items-center gap-2 lg:flex">
              <span>Rows per page</span>
              <Select
                value={String(size)}
                onValueChange={(value) => {
                  setSize(Number(value))
                  setPage(0)
                }}
              >
                <SelectTrigger size="sm" className="w-20" aria-label="Rows per page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent side="top">
                  {SIZES.map((value) => (
                    <SelectItem key={value} value={String(value)}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {pages > 1 && (
              <>
                <span className="font-medium tabular-nums">
                  Page {current + 1} of {pages}
                </span>
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    {steps.map(({ label, icon: Icon, to, off }) => (
                      <PaginationItem key={label}>
                        <Button variant="outline" size="icon" className="size-8" aria-label={label} disabled={off} onClick={() => setPage(to)}>
                          <Icon />
                        </Button>
                      </PaginationItem>
                    ))}
                  </PaginationContent>
                </Pagination>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

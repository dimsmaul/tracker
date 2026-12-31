import { cn } from 'cn'
import { Check, ChevronsUpDown, CirclePlus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { errorMessage } from '@/lib/api'

export type Option = { value: string; label: string; note?: string }

const LIMIT = 50

function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-foreground underline underline-offset-2">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}

export function Combobox({
  label,
  value,
  options,
  onChange,
  placeholder,
  clearLabel,
  onCreate,
  loading,
  error,
  retry,
  id,
  facet,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  placeholder?: string
  clearLabel?: string
  onCreate?: (name: string) => void
  loading?: boolean
  error?: unknown
  retry?: () => void
  id?: string
  facet?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const query = search.trim()
  const found = options.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()))
  const create = onCreate && query && !options.some((option) => option.label.toLowerCase() === query.toLowerCase())
  const chosen = options.find((option) => option.value === value)?.label ?? value

  const change = (next: boolean) => {
    setOpen(next)
    if (next) setSearch('')
  }
  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={change} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size={facet ? 'sm' : 'default'}
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className={cn(facet ? 'border-dashed' : 'w-full min-w-0 justify-between font-normal')}
        >
          {facet ? (
            <>
              <CirclePlus />
              {label}
              {value && (
                <>
                  <Separator orientation="vertical" className="mx-0.5 data-[orientation=vertical]:h-4" />
                  <span className="max-w-32 truncate rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-normal">{chosen}</span>
                </>
              )}
            </>
          ) : (
            <>
              <span className={cn('truncate', !value && 'text-muted-foreground')}>{value ? chosen : placeholder}</span>
              <ChevronsUpDown className="opacity-50" />
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className={cn('w-(--radix-popover-trigger-width) p-0', facet && 'min-w-64')}>
        <Command shouldFilter={false} label={label}>
          <CommandInput placeholder={`Search ${label.toLowerCase()}...`} value={search} onValueChange={setSearch} />
          <CommandList className="p-1">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Spinner />
                Loading
              </div>
            ) : error ? (
              <div className="grid justify-items-center gap-2 px-3 py-4 text-center text-sm">
                <p role="alert" className="text-destructive">
                  {errorMessage(error)}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={retry}>
                  Try again
                </Button>
              </div>
            ) : (
              <>
                {clearLabel && value && !query && (
                  <CommandItem value="__clear__" onSelect={() => pick('')}>
                    <span className="size-4" />
                    {clearLabel}
                  </CommandItem>
                )}
                {found.slice(0, LIMIT).map((option) => (
                  <CommandItem key={option.value} value={option.value} onSelect={() => pick(option.value)}>
                    <Check className={cn(option.value !== value && 'invisible')} />
                    <span className="min-w-0 flex-1" title={option.label}>
                      <span className="block truncate">
                        <Highlight text={option.label} query={query} />
                      </span>
                      {option.note && <span className="block truncate text-xs text-muted-foreground">{option.note}</span>}
                    </span>
                  </CommandItem>
                ))}
                {found.length === 0 && !create && (
                  <p className="px-2 py-6 text-center text-sm break-all">{query ? `No results for “${query}”` : 'No results'}</p>
                )}
                {create && (
                  <CommandItem
                    value="__create__"
                    onSelect={() => {
                      onCreate(query)
                      setOpen(false)
                    }}
                  >
                    <Plus />
                    <span className="truncate">{`Create "${query}"`}</span>
                  </CommandItem>
                )}
                {found.length > LIMIT && <p className="px-2 py-2 text-center text-xs text-muted-foreground">Keep typing to narrow down</p>}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

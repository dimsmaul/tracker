import { CalendarDays } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useIsMobile } from '@/hooks/use-mobile'
import { presets } from '@/lib/filters'
import { day, wibDay } from '@/lib/format'

const toDate = (value: string) => {
  const [year, month, date] = value.split('-').map(Number)
  return new Date(year!, month! - 1, date)
}

const fromDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toDate(value).getTime())

export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (value: { from: string; to: string }) => void }) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<Date | null>(null)
  const mobile = useIsMobile()
  const options = presets()
  const today = toDate(wibDay(new Date()))
  const active = options.find((option) => option.from === from && option.to === to)
  const text = (value: string) => (valid(value) ? day(value, 'medium') : '…')
  const label = active?.label ?? `${text(from)} – ${text(to)}`
  const end = valid(to) ? toDate(to) : today
  const month = mobile ? end : new Date(end.getFullYear(), end.getMonth() - 1, 1)

  const change = (next: boolean) => {
    setOpen(next)
    setStart(null)
  }
  const apply = (value: { from: string; to: string }) => {
    onChange(value)
    change(false)
  }
  const select = (date: Date) => {
    if (!start) return setStart(date)
    const [first, second] = date < start ? [date, start] : [start, date]
    apply({ from: fromDate(first), to: fromDate(second) })
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Period: ${label}`}>
          <CalendarDays />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex max-h-(--radix-popover-content-available-height) w-auto flex-col overflow-auto p-0 sm:flex-row">
        <div className="grid grid-cols-2 content-start gap-1 border-b p-2 sm:w-36 sm:grid-cols-1 sm:border-r sm:border-b-0">
          {options.map((option) => (
            <Button
              key={option.label}
              variant={option === active ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={option === active}
              className="justify-start"
              onClick={() => apply({ from: option.from, to: option.to })}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <Calendar
          mode="range"
          numberOfMonths={mobile ? 1 : 2}
          weekStartsOn={1}
          showOutsideDays={false}
          today={today}
          defaultMonth={month}
          endMonth={today}
          disabled={{ after: today }}
          selected={start ? { from: start, to: start } : valid(from) && valid(to) ? { from: toDate(from), to: toDate(to) } : undefined}
          onSelect={(_, date) => select(date)}
          className="self-center"
        />
      </PopoverContent>
    </Popover>
  )
}

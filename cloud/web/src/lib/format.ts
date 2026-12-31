export const UNKNOWN = 'Not available'

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const smallMoney = new Intl.NumberFormat('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const dayLong = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const dayMedium = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const dayShort = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const isoDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

type Maybe = number | null | undefined

export function num(value: Maybe) {
  return value == null ? null : integer.format(value)
}

export function compact(value: number) {
  return short.format(value)
}

export function usd(value: Maybe) {
  if (value == null) return null
  return `US$${(value !== 0 && Math.abs(value) < 0.01 ? smallMoney : money).format(value)}`
}

export function when(iso: string | null | undefined) {
  return iso ? `${dateTime.format(new Date(iso))} WIB` : null
}

export function day(value: string, style: 'long' | 'medium' | 'short' = 'long') {
  return { long: dayLong, medium: dayMedium, short: dayShort }[style].format(new Date(`${value}T00:00:00Z`))
}

export function wibDay(date: Date) {
  return isoDay.format(date)
}

export function addDays(value: string, amount: number) {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

export function duration(seconds: Maybe) {
  if (seconds == null) return null
  if (seconds < 60) return `${integer.format(seconds)}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export function millis(value: Maybe) {
  if (value == null) return null
  return value < 1000 ? `${integer.format(value)} ms` : `${decimal.format(value / 1000)} s`
}

export function sum(values: Maybe[]) {
  const known = values.filter((value) => value != null)
  return known.length === 0 ? null : known.reduce((total, value) => total + value, 0)
}

export function isQuiet(lastDataAt: string | null, now = Date.now()) {
  return lastDataAt === null || now - Date.parse(lastDataAt) > 24 * 60 * 60 * 1000
}

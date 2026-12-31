import { afterEach, describe, expect, it, vi } from 'vitest'
import { filterQuery, presets, previousRange, range } from './filters'
import { day, isQuiet, num, sum, usd, when, wibDay } from './format'
import { byDay } from './tokens'

describe('WIB dates', () => {
  it('moves to the next day after 17:00 UTC', () => {
    expect(wibDay(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01')
    expect(wibDay(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31')
  })

  it('formats in WIB with English month names', () => {
    expect(when('2026-12-31T07:02:00.000Z')).toMatch(/^31 Dec 2026.*14:02 WIB$/)
    expect(day('2026-12-31')).toMatch(/^Thu,? 31 Dec 2026$/)
  })

  it('builds inclusive ranges', () => {
    const now = new Date('2026-12-31T20:00:00Z')
    expect(range(1, now)).toEqual({ from: '2027-01-01', to: '2027-01-01' })
    expect(range(7, now)).toEqual({ from: '2026-12-26', to: '2027-01-01' })
  })

  it('builds the date picker presets and the period before a range', () => {
    const now = new Date('2026-12-31T20:00:00Z')
    expect(presets(now).at(-1)).toEqual({ label: 'Last month', from: '2026-12-01', to: '2026-12-31' })
    expect(previousRange('2026-12-26', '2027-01-01')).toEqual({ from: '2026-12-19', to: '2026-12-25' })
  })
})

describe('tokens per day', () => {
  it('fills days without data with zero and keeps unknown values unknown', () => {
    const row = (day: string, value: number | null) => ({ day, tokens_input: value, tokens_output: value })
    expect(byDay([row('2026-12-23', 2), row('2026-12-25', null)], '2026-12-23', '2026-12-25')).toEqual([
      { day: '2026-12-23', direct: 4, cache: null, total: 4 },
      { day: '2026-12-24', direct: 0, cache: 0, total: 0 },
      { day: '2026-12-25', direct: null, cache: null, total: null },
    ])
  })
})

describe('numbers', () => {
  it('uses English separators', () => {
    expect(num(1234567)).toBe('1,234,567')
    expect(usd(1234.5)).toBe('US$1,234.50')
    expect(usd(0.0042)).toBe('US$0.0042')
  })

  it('never turns null into zero', () => {
    expect(num(null)).toBeNull()
    expect(usd(null)).toBeNull()
    expect(sum([null, null])).toBeNull()
    expect(sum([null, 2, 3])).toBe(5)
    expect(num(0)).toBe('0')
  })

  it('marks a key quiet after 24 hours', () => {
    const now = Date.parse('2027-01-01T00:00:00Z')
    expect(isQuiet(null, now)).toBe(true)
    expect(isQuiet('2026-12-30T23:59:00Z', now)).toBe(true)
    expect(isQuiet('2026-12-31T01:00:00Z', now)).toBe(false)
  })
})

describe('URL filters', () => {
  it('keeps only known, non-empty filters', () => {
    const params = new URLSearchParams('from=2026-12-01&user=3&team=&key=aut_x')
    expect(filterQuery(params)).toBe('from=2026-12-01&user=3')
  })
})

describe('CSRF', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  function stub(statuses: number[]) {
    let token = 0
    const calls: string[] = []
    vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
      if (path === '/api/session') return Response.json({ admin: null, csrf: `t${++token}` })
      calls.push((init?.headers as Record<string, string>)['x-csrf-token']!)
      const status = statuses.shift() ?? 204
      if (status === 204) return new Response(null, { status })
      return Response.json({ error: 'bad_csrf' }, { status })
    })
    return calls
  }

  it('refreshes the token once after bad_csrf', async () => {
    const calls = stub([403, 204])
    const { post } = await import('./api')
    await post('/api/teams', { name: 'A' })
    expect(calls).toEqual(['t1', 't2'])
  })

  it('gives up after the second bad_csrf', async () => {
    const calls = stub([403, 403])
    const { post } = await import('./api')
    await expect(post('/api/teams')).rejects.toMatchObject({ code: 'bad_csrf' })
    expect(calls).toHaveLength(2)
  })

  it('drops the pre-login token after login', async () => {
    const calls = stub([])
    const { post } = await import('./api')
    await post('/api/login', {})
    await post('/api/logout')
    expect(calls).toEqual(['t1', 't2'])
  })
})

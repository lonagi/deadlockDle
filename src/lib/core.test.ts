import { describe, expect, it } from 'vitest'
import { dayIndex, dateForIndex, EPOCH_DATE, formatCountdown, msUntilReset, RESET_UTC_OFFSET_MIN } from './daily'
import { applyWin, displayStreak, emptyStats } from './stats'
import { compareDamage, compareDate, compareNumber, compareSet } from './compare'
import { findExact, normalize, searchEntries } from './text'
import { hashString, mulberry32, pickIndex, seededShuffle } from './rng'
import { pluralRu, triesAfter } from './i18n'
import * as gen from '../../scripts/gen-schedule.mjs'

describe('daily clock (Moscow midnight)', () => {
  it('day 0 starts exactly at 00:00 MSK on the epoch date', () => {
    expect(dayIndex(new Date('2026-12-16T20:59:59Z'))).toBe(0) // still Dec 16 in Moscow → clamped to 0
    expect(dayIndex(new Date('2026-12-16T21:00:00Z'))).toBe(0) // 00:00 MSK Dec 17
    expect(dayIndex(new Date('2026-12-17T20:59:59Z'))).toBe(0)
    expect(dayIndex(new Date('2026-12-17T21:00:00Z'))).toBe(1)
    expect(dayIndex(new Date('2027-01-16T21:00:00Z'))).toBe(31)
  })
  it('countdown hits the next Moscow midnight', () => {
    expect(msUntilReset(new Date('2026-12-17T20:00:00Z'))).toBe(3_600_000)
    expect(msUntilReset(new Date('2026-12-17T21:00:00Z'))).toBe(86_400_000)
    expect(formatCountdown(3_723_000)).toBe('01:02:03')
  })
  it('dates map back to indices', () => {
    expect(dateForIndex(0)).toBe(EPOCH_DATE)
    expect(dateForIndex(15)).toBe('2027-01-01')
  })
  it('script constants match the app', () => {
    expect(gen.EPOCH_DATE).toBe(EPOCH_DATE)
    expect(gen.RESET_UTC_OFFSET_MIN).toBe(RESET_UTC_OFFSET_MIN)
    const now = new Date('2027-03-05T22:15:00Z')
    expect(gen.todayIndex(now)).toBe(dayIndex(now))
  })
})

describe('rng parity with scripts/gen-schedule.mjs', () => {
  it('hash and prng are identical', () => {
    for (const s of ['', 'classic:0', 'item|12|1,2,3', 'мо и мелкий']) {
      expect(gen.hashString(s)).toBe(hashString(s))
      const a = mulberry32(hashString(s))
      const b = gen.mulberry32(gen.hashString(s))
      for (let i = 0; i < 5; i++) expect(b()).toBe(a())
    }
  })
  it('hash is an unsigned 32-bit integer, so picks are always in range', () => {
    for (let i = 0; i < 5000; i++) {
      const h = hashString(`seed-${i}`)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThanOrEqual(0xffffffff)
      const k = pickIndex(`classic:${i}:quote`, 25)
      expect(k).toBeGreaterThanOrEqual(0)
      expect(k).toBeLessThan(25)
    }
  })
  it('shuffle and pick are deterministic', () => {
    expect(seededShuffle([1, 2, 3, 4, 5], 'x')).toEqual(seededShuffle([1, 2, 3, 4, 5], 'x'))
    expect(pickIndex('x', 7)).toBe(pickIndex('x', 7))
    expect(pickIndex('x', 7)).toBeLessThan(7)
  })
})

describe('stats & streaks', () => {
  it('counts consecutive days and resets after a gap', () => {
    let s = emptyStats()
    s = applyWin(s, 10, 3)
    s = applyWin(s, 11, 1)
    expect(s.currentStreak).toBe(2)
    const extra = applyWin(s, 11, 5) // an extra round the same day: counts as a win, streak unchanged
    expect(extra.currentStreak).toBe(2)
    expect(extra.wins).toBe(3)
    s = applyWin(s, 13, 12)
    expect(s.currentStreak).toBe(1)
    expect(s.maxStreak).toBe(2)
    expect(s.wins).toBe(3)
    expect(s.distribution[0]).toBe(1)
    expect(s.distribution[2]).toBe(1)
    expect(s.distribution[9]).toBe(1) // 10+ bucket
  })
  it('displayed streak breaks if yesterday was missed', () => {
    const s = applyWin(applyWin(emptyStats(), 5, 2), 6, 2)
    expect(displayStreak(s, 6)).toBe(2)
    expect(displayStreak(s, 7)).toBe(2)
    expect(displayStreak(s, 8)).toBe(0)
  })
})

describe('compare', () => {
  it('numbers give arrows pointing to the answer', () => {
    expect(compareNumber(700, 800)).toEqual({ mark: 'wrong', arrow: 'up' })
    expect(compareNumber(800, 700)).toEqual({ mark: 'wrong', arrow: 'down' })
    expect(compareNumber(3, 3)).toEqual({ mark: 'correct', arrow: null })
  })
  it('sets give partial on overlap', () => {
    expect(compareSet(['Undead', 'Vampire'], ['Undead'])).toEqual({ mark: 'partial', arrow: null })
    expect(compareSet(['Human'], ['Human'])).toEqual({ mark: 'correct', arrow: null })
    expect(compareSet(['Human'], ['Ixian'])).toEqual({ mark: 'wrong', arrow: null })
  })
  it('damage: hybrid is a partial match for bullets or spirit', () => {
    expect(compareDamage('hybrid', 'bullet')).toEqual({ mark: 'partial', arrow: null })
    expect(compareDamage('spirit', 'hybrid')).toEqual({ mark: 'partial', arrow: null })
    expect(compareDamage('bullet', 'spirit')).toEqual({ mark: 'wrong', arrow: null })
    expect(compareDamage('spirit', 'spirit')).toEqual({ mark: 'correct', arrow: null })
  })
  it('dates: same year is partial', () => {
    expect(compareDate('2024-04-24', '2024-08-15')).toEqual({ mark: 'partial', arrow: 'up' })
    expect(compareDate('2026-02-02', '2024-04-24')).toEqual({ mark: 'wrong', arrow: 'down' })
    expect(compareDate('2025-01-17', '2025-01-17')).toEqual({ mark: 'correct', arrow: null })
  })
})

describe('search', () => {
  const entries = [
    { id: 1, terms: ['Мо и Мелкий', 'Mo & Krill'] },
    { id: 2, terms: ['Серый Коготь', 'Grey Talon'] },
    { id: 3, terms: ['Ёжик', 'Hedgehog'] },
  ]
  it('normalizes ё, case, punctuation and ampersands', () => {
    expect(normalize('  Mo & Krill! ')).toBe('mo and krill')
    expect(normalize('Ёжик')).toBe('ежик')
  })
  it('ranks prefix matches and finds word prefixes', () => {
    expect(searchEntries(entries, 'кого').map((e) => e.id)).toEqual([2])
    expect(searchEntries(entries, 'talon').map((e) => e.id)).toEqual([2])
    expect(searchEntries(entries, 'ежи').map((e) => e.id)).toEqual([3])
    expect(findExact(entries, 'mo and krill')?.id).toBe(1)
  })
  it('countdown uses the accusative after "через"', () => {
    expect([1, 2, 5, 21].map((n) => triesAfter(n, 'ru'))).toEqual(['через 1 попытку', 'через 2 попытки', 'через 5 попыток', 'через 21 попытку'])
    expect(triesAfter(1, 'en')).toBe('in 1 try')
  })
  it('russian plurals', () => {
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => pluralRu(n, 'a', 'b', 'c'))).toEqual(['a', 'b', 'c', 'c', 'a', 'b', 'c'])
  })
})

describe('schedule generator', () => {
  const heroes = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    abilities: [{}],
    images: { card: 'x' },
    emoji: ['a', 'b', 'c', 'd', 'e'],
    // quote pool: even ids; voice pool (>= MIN_VOICE_CLIPS English clips): ids 2, 6, 10; id 4 has only 2 clips
    quoteCount: i % 2 ? 3 : 0,
    voiceCount: i % 4 === 1 ? 3 : i === 3 ? 2 : 0,
  }))
  const items = Array.from({ length: 30 }, (_, i) => ({ id: 1000 + i }))

  it('pools are identical to src/lib/pools.ts', async () => {
    const app = await import('./pools')
    type AppArgs = Parameters<typeof app.poolsFromData>
    const h = heroes as unknown as AppArgs[0]
    const itemList = items as unknown as AppArgs[1]
    expect(gen.MIN_VOICE_CLIPS).toBe(app.MIN_VOICE_CLIPS)
    expect(gen.poolsFromData(heroes, items)).toEqual(app.poolsFromData(h, itemList))
    expect(gen.poolsFromData(heroes, items, 1)).toEqual(app.poolsFromData(h, itemList, 1))
    expect(app.poolsFromData(h, itemList).voice).not.toContain(4)
    expect(app.poolsFromData(h, itemList, 1).voice).toContain(4)
  })

  it('never repeats inside the window and keeps past days on regeneration', () => {
    const first = gen.buildSchedule({ heroes, items, previous: null, today: 0, totalDays: 120 })
    for (const mode of gen.ALL_MODES) {
      const list: number[] = first.modes[mode]
      const pool: number[] = gen.poolsFromData(heroes, items)[mode]
      expect(list).toHaveLength(120)
      expect(list.every((id) => pool.includes(id))).toBe(true)
      const window = gen.repeatWindow(pool.length)
      for (let d = 0; d < list.length; d++) {
        expect(list.slice(Math.max(0, d - window), d)).not.toContain(list[d])
      }
    }
    // A new hero appears on day 40: days 0..40+FROZEN_DAYS must be untouched.
    const keep = 41 + gen.FROZEN_DAYS
    const more = [...heroes, { ...heroes[0], id: 99 }]
    const second = gen.buildSchedule({ heroes: more, items, previous: first, today: 40, totalDays: 120 })
    for (const mode of gen.ALL_MODES) {
      expect(second.modes[mode].slice(0, keep)).toEqual(first.modes[mode].slice(0, keep))
    }
    expect(second.modes.classic.slice(keep)).toContain(99)
  })

  it('regenerating with unchanged data reproduces the same schedule', () => {
    const first = gen.buildSchedule({ heroes, items, previous: null, today: 0, totalDays: 200 })
    const again = gen.buildSchedule({ heroes, items, previous: first, today: 50, totalDays: 200 })
    expect(again.modes).toEqual(first.modes)
  })
})

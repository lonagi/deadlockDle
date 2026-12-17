#!/usr/bin/env node
// Generates src/schedule/schedule.json — which hero/item is the answer for each mode on each day.
//
// * Day index 0 = EPOCH_DATE (see src/lib/daily.ts — constants must stay in sync, a test checks it).
// * Past days, today and tomorrow are never changed on regeneration, so refreshing data
//   (new heroes, new items) never swaps an answer that players may already be solving.
// * Within a mode an answer does not repeat until ~75% of the pool has been used.
// * Hero modes try not to share the same hero on the same day.
//
// Usage: node scripts/gen-schedule.mjs [--days 1100] [--today YYYY-MM-DD]

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const EPOCH_DATE = '2026-12-17'
export const RESET_UTC_OFFSET_MIN = 180
export const HERO_MODES = ['classic', 'quote', 'ability', 'splash', 'emoji', 'voice']
export const ITEM_MODES = ['item']
export const ALL_MODES = [...HERO_MODES, ...ITEM_MODES]

const DAY_MS = 86_400_000
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'src', 'schedule', 'schedule.json')

// ---- deterministic helpers (identical to src/lib/rng.ts) ----
export function hashString(input) {
  let h1 = 0xdeadbeef ^ 0
  let h2 = 0x41c6ce57 ^ 0
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (((h2 >>> 0) ^ (h1 >>> 0)) >>> 0) || 1
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function calendarDayNumber(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
}

export function todayIndex(now = new Date()) {
  const local = Math.floor((now.getTime() + RESET_UTC_OFFSET_MIN * 60_000) / DAY_MS)
  return Math.max(0, local - calendarDayNumber(EPOCH_DATE))
}

// ---- pools (identical rules to src/lib/pools.ts) ----
export function poolsFromData(heroes, items) {
  const ids = (list) => list.map((x) => x.id).sort((a, b) => a - b)
  const usableQuotes = (h) => (h.quotes ?? []).filter((q) => !q.nameLeak && q.text)
  return {
    classic: ids(heroes),
    quote: ids(heroes.filter((h) => usableQuotes(h).length > 0)),
    ability: ids(heroes.filter((h) => (h.abilities ?? []).length > 0)),
    splash: ids(heroes.filter((h) => h.images && (h.images.card || h.images.critical || h.images.gloat))),
    emoji: ids(heroes.filter((h) => (h.emoji ?? []).length >= 5)),
    voice: ids(heroes.filter((h) => usableQuotes(h).some((q) => q.audio))),
    item: ids(items),
  }
}

/**
 * Extends `kept` (answers already fixed) up to `total` days.
 * `takenByDay(d)` returns ids already used by other modes on day d (soft constraint).
 */
export function extendMode(mode, pool, kept, total, takenByDay = () => new Set()) {
  const result = kept.slice(0, total)
  if (pool.length === 0) return result
  const window = Math.max(1, Math.min(pool.length - 1, Math.floor(pool.length * 0.75)))
  const rand = mulberry32(hashString(`${mode}|${result.length}|${pool.join(',')}`))
  for (let d = result.length; d < total; d++) {
    const recent = new Set(result.slice(Math.max(0, d - window), d))
    let candidates = pool.filter((id) => !recent.has(id))
    if (candidates.length === 0) candidates = pool.slice()
    const taken = takenByDay(d)
    const free = candidates.filter((id) => !taken.has(id))
    const from = free.length > 0 ? free : candidates
    result.push(from[Math.floor(rand() * from.length)])
  }
  return result
}

export function buildSchedule({ heroes, items, previous, today, totalDays }) {
  const pools = poolsFromData(heroes, items)
  const keepUntil = today + 1 // inclusive: never touch today/tomorrow
  const modes = {}
  const byDay = new Map()
  const takenByDay = (d) => byDay.get(d) ?? new Set()
  for (const mode of ALL_MODES) {
    const prev = previous?.modes?.[mode] ?? []
    const kept = prev.slice(0, keepUntil + 1)
    const list = extendMode(mode, pools[mode], kept, totalDays, HERO_MODES.includes(mode) ? takenByDay : undefined)
    modes[mode] = list
    if (HERO_MODES.includes(mode)) {
      list.forEach((id, d) => {
        if (!byDay.has(d)) byDay.set(d, new Set())
        byDay.get(d).add(id)
      })
    }
  }
  return { epoch: EPOCH_DATE, resetUtcOffsetMinutes: RESET_UTC_OFFSET_MIN, days: totalDays, modes }
}

async function main() {
  const args = process.argv.slice(2)
  const arg = (name) => {
    const i = args.indexOf(name)
    return i >= 0 ? args[i + 1] : undefined
  }
  const today = arg('--today') ? Math.max(0, calendarDayNumber(arg('--today')) - calendarDayNumber(EPOCH_DATE)) : todayIndex()
  const totalDays = Math.max(Number(arg("--days") ?? 0) || 0, today + 1095)
  const heroes = JSON.parse(await readFile(path.join(ROOT, 'src/data/heroes.json'), 'utf8')).heroes
  const items = JSON.parse(await readFile(path.join(ROOT, 'src/data/items.json'), 'utf8')).items
  const previous = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : null
  const schedule = buildSchedule({ heroes, items, previous, today, totalDays })
  await mkdir(path.dirname(OUT), { recursive: true })
  await writeFile(OUT, JSON.stringify(schedule) + '\n')
  const pools = poolsFromData(heroes, items)
  console.log(`schedule: today=#${today + 1}, ${totalDays} days, pools: ` + ALL_MODES.map((m) => `${m}=${pools[m].length}`).join(' '))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}

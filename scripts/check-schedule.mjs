#!/usr/bin/env node
// Fails if the answer schedule changes any day that players may already have seen.
// Usage: node scripts/check-schedule.mjs <base-schedule.json> [--today YYYY-MM-DD]
//   Compares src/schedule/schedule.json with the base branch's copy: every day up to and
//   including tomorrow (Moscow time) must be identical in every mode. Also warns if a day
//   in the next FROZEN_DAYS references an answer that is no longer in its pool.

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ALL_MODES, EPOCH_DATE, FROZEN_DAYS, calendarDayNumber, poolsFromData, todayIndex } from './gen-schedule.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const basePath = args.find((a) => !a.startsWith('--'))
const todayArg = args.includes('--today') ? args[args.indexOf('--today') + 1] : null
if (!basePath) {
  console.error('usage: node scripts/check-schedule.mjs <base-schedule.json> [--today YYYY-MM-DD]')
  process.exit(2)
}

const today = todayArg ? Math.max(0, calendarDayNumber(todayArg) - calendarDayNumber(EPOCH_DATE)) : todayIndex()
const read = async (p) => JSON.parse(await readFile(p, 'utf8'))
const base = await read(path.resolve(basePath))
const current = await read(path.join(ROOT, 'src/schedule/schedule.json'))
const heroes = (await read(path.join(ROOT, 'src/data/heroes.json'))).heroes
const items = (await read(path.join(ROOT, 'src/data/items.json'))).items
const pools = poolsFromData(heroes, items)

let errors = 0
for (const mode of ALL_MODES) {
  const a = base.modes?.[mode] ?? []
  const b = current.modes?.[mode] ?? []
  for (let d = 0; d <= today + 1 && d < a.length; d++) {
    if (a[d] !== b[d]) {
      console.error(`x ${mode} day #${d + 1}: base ${a[d]} -> new ${b[d]} (already live or about to go live)`)
      errors++
    }
  }
  for (let d = 0; d <= today + FROZEN_DAYS && d < b.length; d++) {
    if (!pools[mode].includes(b[d])) console.warn(`! ${mode} day #${d + 1}: answer ${b[d]} is not in the current ${mode} pool (the app will fall back)`)
  }
}
if (errors) {
  console.error(`\nSchedule check FAILED: ${errors} live day(s) changed. Regenerate with node scripts/gen-schedule.mjs on top of the base schedule.`)
  process.exit(1)
}
console.log(`Schedule check OK: days #1..#${today + 2} unchanged in all ${ALL_MODES.length} modes.`)

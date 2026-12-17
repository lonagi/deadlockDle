import schedule from '../schedule/schedule.json'
import { heroes, items } from '../data'
import type { Hero, Item } from '../data/types'
import { pickIndex } from './rng'
import { poolsFromData, type ModeId } from './pools'

interface ScheduleFile {
  epoch: string
  modes: Partial<Record<ModeId, number[]>>
}

export const pools = poolsFromData(heroes, items)
/** Everything that CAN be served (looser than `pools`, which new schedules draw from). */
const servable = poolsFromData(heroes, items, 1)

const heroById = new Map<number, Hero>(heroes.map((h) => [h.id, h]))
const itemById = new Map<number, Item>(items.map((i) => [i.id, i]))

/** Answer id for a mode/day: from the pre-generated schedule, or a deterministic fallback. */
export function answerId(mode: ModeId, day: number): number {
  const pool = pools[mode]
  const fromSchedule = (schedule as ScheduleFile).modes[mode]?.[day]
  if (fromSchedule != null && servable[mode].includes(fromSchedule)) return fromSchedule
  return pool[pickIndex(`${mode}:${day}`, pool.length)]
}

export function answerHero(mode: Exclude<ModeId, 'item'>, day: number): Hero {
  const hero = heroById.get(answerId(mode, day))
  if (!hero) throw new Error(`No hero for ${mode} day ${day}`)
  return hero
}

export function answerItem(day: number): Item {
  const item = itemById.get(answerId('item', day))
  if (!item) throw new Error(`No item for day ${day}`)
  return item
}

export function getHero(id: number): Hero | undefined {
  return heroById.get(id)
}

export function getItem(id: number): Item | undefined {
  return itemById.get(id)
}

/** Deterministic per-day variant index (which ability / quote / art crop). */
export function variant(mode: ModeId, day: number, salt: string, n: number): number {
  return pickIndex(`${mode}:${day}:${salt}`, n)
}

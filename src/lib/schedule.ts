import schedule from '../schedule/schedule.json'
import { heroes, items } from '../data'
import type { Hero, Item } from '../data/types'
import { pickIndex, seededShuffle } from './rng'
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

/**
 * Puzzles of a day: round 0 is the daily puzzle (same for everyone, from the pre-generated
 * schedule); rounds 1, 2, 3… are extra puzzles the player can keep solving. Extra rounds walk
 * through a per-day shuffle of the pool, so everyone gets the same sequence on the same day.
 */
function dailyId(mode: ModeId, day: number): number {
  const pool = pools[mode]
  const fromSchedule = (schedule as ScheduleFile).modes[mode]?.[day]
  return fromSchedule != null && servable[mode].includes(fromSchedule) ? fromSchedule : pool[pickIndex(`${mode}:${day}`, pool.length)]
}

export function answerId(mode: ModeId, day: number, round = 0): number {
  const daily = dailyId(mode, day)
  if (round <= 0) return daily
  // Extra rounds never repeat today's daily puzzle nor spoil tomorrow's.
  const skip = new Set([daily, dailyId(mode, day + 1)])
  const extra = seededShuffle(
    pools[mode].filter((id) => !skip.has(id)),
    `${mode}|${day}|extra`,
  )
  return extra.length ? extra[(round - 1) % extra.length] : daily
}

export function answerHero(mode: Exclude<ModeId, 'item'>, day: number, round = 0): Hero {
  const hero = heroById.get(answerId(mode, day, round))
  if (!hero) throw new Error(`No hero for ${mode} day ${day} round ${round}`)
  return hero
}

export function answerItem(day: number, round = 0): Item {
  const item = itemById.get(answerId('item', day, round))
  if (!item) throw new Error(`No item for day ${day} round ${round}`)
  return item
}

export function getHero(id: number): Hero | undefined {
  return heroById.get(id)
}

export function getItem(id: number): Item | undefined {
  return itemById.get(id)
}

/** Seed of one puzzle for variant(): the day for the daily puzzle (unchanged), "day.round" for extra rounds. */
export type PuzzleSeed = number | string

export function puzzleSeed(day: number, round = 0): PuzzleSeed {
  return round > 0 ? `${day}.${round}` : day
}

/** Deterministic per-puzzle variant index (which ability / quote / art crop). */
export function variant(mode: ModeId, seed: PuzzleSeed, salt: string, n: number): number {
  return pickIndex(`${mode}:${seed}:${salt}`, n)
}

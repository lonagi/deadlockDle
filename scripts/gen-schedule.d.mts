// Type declarations for gen-schedule.mjs (used by unit tests).
export const EPOCH_DATE: string
export const RESET_UTC_OFFSET_MIN: number
export const HERO_MODES: string[]
export const ITEM_MODES: string[]
export const ALL_MODES: string[]
export const FROZEN_DAYS: number
export const MIN_VOICE_CLIPS: number
export function repeatWindow(n: number): number
export function hashString(input: string): number
export function mulberry32(seed: number): () => number
export function calendarDayNumber(isoDate: string): number
export function todayIndex(now?: Date): number
export function poolsFromData(heroes: readonly unknown[], items: readonly unknown[], minVoiceClips?: number): Record<string, number[]>
export function extendMode(
  mode: string,
  pool: number[],
  kept: number[],
  total: number,
  takenByDay?: (d: number) => Set<number>,
): number[]
export interface Schedule {
  epoch: string
  resetUtcOffsetMinutes: number
  days: number
  modes: Record<string, number[]>
}
export function buildSchedule(input: {
  heroes: unknown[]
  items: unknown[]
  previous: Schedule | null
  today: number
  totalDays: number
  freeze?: number
}): Schedule

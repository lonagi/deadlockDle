// Daily clock: a new puzzle starts every day at 00:00 Moscow time (UTC+3, no DST).

export const RESET_UTC_OFFSET_MIN = 180
export const RESET_TZ_LABEL = 'UTC+3 (Москва)'
/** Day #1 of deadlockDle. Index 0 in the schedule. */
export const EPOCH_DATE = '2026-12-17'

const DAY_MS = 86_400_000
const OFFSET_MS = RESET_UTC_OFFSET_MIN * 60_000

/** Days since 1970-01-01 for a YYYY-MM-DD calendar date. */
export function calendarDayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
}

const EPOCH_DAY = calendarDayNumber(EPOCH_DATE)

/** Calendar day number (in the reset timezone) for an instant. */
export function localDayNumber(now: Date): number {
  return Math.floor((now.getTime() + OFFSET_MS) / DAY_MS)
}

/** 0-based puzzle index for an instant (0 on EPOCH_DATE). Never negative. */
export function dayIndex(now: Date = new Date()): number {
  return Math.max(0, localDayNumber(now) - EPOCH_DAY)
}

/** Public puzzle number shown to players (#1 on EPOCH_DATE). */
export function puzzleNumber(index: number): number {
  return index + 1
}

/** Milliseconds until the next daily reset. */
export function msUntilReset(now: Date = new Date()): number {
  const next = (localDayNumber(now) + 1) * DAY_MS - OFFSET_MS
  return Math.max(0, next - now.getTime())
}

/** YYYY-MM-DD (reset timezone) for a puzzle index. */
export function dateForIndex(index: number): string {
  return new Date((EPOCH_DAY + index) * DAY_MS).toISOString().slice(0, 10)
}

export function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

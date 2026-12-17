import { keys, readJSON, writeJSON } from './storage'

/** distribution[i] = wins that took (i + 1) guesses; the last bucket is "10+". */
export const DISTRIBUTION_BUCKETS = 10

export interface ModeStats {
  wins: number
  currentStreak: number
  maxStreak: number
  lastWonDay: number | null
  totalGuesses: number
  distribution: number[]
}

export function emptyStats(): ModeStats {
  return {
    wins: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastWonDay: null,
    totalGuesses: 0,
    distribution: Array.from({ length: DISTRIBUTION_BUCKETS }, () => 0),
  }
}

export function getStats(mode: string): ModeStats {
  const stored = readJSON<Partial<ModeStats>>(keys.stats(mode), {})
  const base = emptyStats()
  const dist = Array.isArray(stored.distribution) ? stored.distribution : base.distribution
  return {
    ...base,
    ...stored,
    distribution: base.distribution.map((_, i) => Number(dist[i]) || 0),
  }
}

/**
 * Pure win update. Every solved puzzle counts (the daily one and extra rounds); the streak
 * counts days with at least one win, so it changes only on the first win of a day.
 */
export function applyWin(prev: ModeStats, day: number, guessCount: number): ModeStats {
  const firstWinToday = prev.lastWonDay !== day
  const continues = prev.lastWonDay !== null && prev.lastWonDay === day - 1
  const currentStreak = firstWinToday ? (continues ? prev.currentStreak + 1 : 1) : prev.currentStreak
  const distribution = prev.distribution.slice()
  const bucket = Math.min(Math.max(guessCount, 1), DISTRIBUTION_BUCKETS) - 1
  distribution[bucket] += 1
  return {
    wins: prev.wins + 1,
    currentStreak,
    maxStreak: Math.max(prev.maxStreak, currentStreak),
    lastWonDay: day,
    totalGuesses: prev.totalGuesses + guessCount,
    distribution,
  }
}

export function recordWin(mode: string, day: number, guessCount: number): ModeStats {
  const next = applyWin(getStats(mode), day, guessCount)
  writeJSON(keys.stats(mode), next)
  return next
}

/** Streak as it should be displayed today: broken if yesterday was missed. */
export function displayStreak(stats: ModeStats, today: number): number {
  if (stats.lastWonDay === null) return 0
  return stats.lastWonDay >= today - 1 ? stats.currentStreak : 0
}

export function averageGuesses(stats: ModeStats): number {
  return stats.wins ? stats.totalGuesses / stats.wins : 0
}

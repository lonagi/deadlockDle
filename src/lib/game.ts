import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { dayIndex, msUntilReset } from './daily'
import { keys, readJSON, writeJSON } from './storage'
import { getStats, recordWin, type ModeStats } from './stats'
import { answerId as scheduledAnswerId } from './schedule'
import type { ModeId } from './pools'

export interface GameState {
  /** Answer id this state belongs to (protects against data changes mid-day). */
  answerId: number
  /** Guessed ids, oldest first. */
  guesses: number[]
  solved: boolean
  /** Optional per-mode extras (bonus round, toggles, revealed hints...). */
  extra: Record<string, unknown>
}

const freshState = (answerId: number): GameState => ({ answerId, guesses: [], solved: false, extra: {} })

export function loadGame(mode: ModeId, day: number, answerId: number, round = 0): GameState {
  const stored = readJSON<GameState | null>(keys.game(mode, day, round), null)
  if (!stored || stored.answerId !== answerId || !Array.isArray(stored.guesses)) return freshState(answerId)
  return { ...freshState(answerId), ...stored, extra: stored.extra ?? {} }
}

// ---- progress notifications (mode bar / home page re-render after a win) ----
const PROGRESS_EVENT = 'ddle:progress'
let progressVersion = 0

function notifyProgress() {
  progressVersion++
  window.dispatchEvent(new Event(PROGRESS_EVENT))
}

function subscribeProgress(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith('ddle:')) {
      progressVersion++
      cb()
    }
  }
  window.addEventListener(PROGRESS_EVENT, cb)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(PROGRESS_EVENT, cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** Re-renders the caller whenever any puzzle is solved (in this tab or another one). */
export function useProgressVersion(): number {
  return useSyncExternalStore(subscribeProgress, () => progressVersion, () => 0)
}

/** True if today's puzzle of this mode is solved (for the current answer). */
export function isSolved(mode: ModeId, day: number): boolean {
  const stored = readJSON<GameState | null>(keys.game(mode, day), null)
  return stored?.solved === true && stored.answerId === scheduledAnswerId(mode, day)
}

// ---- rounds: unlimited extra puzzles per day ----
const ROUND_EVENT = 'ddle:round'

/** In-memory copy, so "Another puzzle" still works when localStorage is blocked or full. */
const memRound = new Map<string, number>()
/** Session-only "show this round" override (e.g. going back to the daily puzzle to share it). */
const viewOverride = new Map<string, number>()

/** The furthest round the player has reached today in `mode`. */
export function latestRound(mode: ModeId, day: number): number {
  const r = readJSON<number>(keys.round(mode, day), 0)
  const stored = Number.isInteger(r) && r > 0 ? r : 0
  return Math.max(stored, memRound.get(keys.round(mode, day)) ?? 0)
}

/** The round currently shown in `mode` (0 = the daily puzzle). */
export function getRound(mode: ModeId, day: number): number {
  return viewOverride.get(keys.round(mode, day)) ?? latestRound(mode, day)
}

function emitRound() {
  window.dispatchEvent(new Event(ROUND_EVENT))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

/**
 * Goes to the next puzzle of the day: the round after the one just finished, or back to the
 * furthest round reached when the player was revisiting an earlier one (e.g. the daily puzzle).
 */
export function startNextRound(mode: ModeId, day: number, fromRound = getRound(mode, day)): void {
  const key = keys.round(mode, day)
  const next = Math.max(latestRound(mode, day), fromRound + 1)
  viewOverride.delete(key)
  memRound.set(key, next)
  writeJSON(key, next)
  emitRound()
}

/** Shows an earlier round of today (only the daily puzzle is offered in the UI). */
export function viewRound(mode: ModeId, day: number, round: number): void {
  viewOverride.set(keys.round(mode, day), round)
  emitRound()
}

function subscribeRound(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.includes(':round:')) cb()
  }
  window.addEventListener(ROUND_EVENT, cb)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(ROUND_EVENT, cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** The round the player is on in `mode` today (0 = the daily puzzle). */
export function useRound(mode: ModeId | undefined, day: number): number {
  return useSyncExternalStore(
    subscribeRound,
    () => (mode ? getRound(mode, day) : 0),
    () => 0,
  )
}

/** Current puzzle index; re-renders automatically at the daily reset (also after sleep/background). */
export function useToday(): number {
  const [day, setDay] = useState(() => dayIndex())
  useEffect(() => {
    const sync = () => setDay(dayIndex())
    // Timer for the exact reset, plus a cheap periodic check: timers can be delayed or skipped
    // while the device sleeps, and the clock can be adjusted.
    const timer = window.setTimeout(sync, msUntilReset() + 250)
    const interval = window.setInterval(sync, 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [day])
  return day
}

export interface DailyGame {
  state: GameState
  guesses: number[]
  solved: boolean
  stats: ModeStats
  /** Adds a guess. Returns true when it is the answer. Ignores duplicates and guesses after solving. */
  addGuess: (id: number) => boolean
  setExtra: (patch: Record<string, unknown>) => void
}

export function useDailyGame(mode: ModeId, day: number, answerId: number, round = 0): DailyGame {
  const [state, setState] = useState<GameState>(() => loadGame(mode, day, answerId, round))
  const [stats, setStats] = useState<ModeStats>(() => getStats(mode))

  // Reload when the day/round/answer changes (midnight rollover or navigation between modes).
  const currentKey = `${mode}:${day}:${round}:${answerId}`
  const [loadedFor, setLoadedFor] = useState(currentKey)
  if (loadedFor !== currentKey) {
    setLoadedFor(currentKey)
    setState(loadGame(mode, day, answerId, round))
    setStats(getStats(mode))
  }

  // In-memory state is the source of truth (localStorage may be blocked or full); keep a ref
  // so callbacks always see the latest value, even between renders.
  const stateRef = useRef(state)
  useLayoutEffect(() => {
    stateRef.current = state
  }, [state])

  const commit = useCallback(
    (next: GameState) => {
      stateRef.current = next
      setState(next)
      writeJSON(keys.game(mode, day, round), next)
    },
    [mode, day, round],
  )

  // Another tab played the same puzzle: adopt its (newer) state.
  useEffect(() => {
    const key = `ddle:v1:${keys.game(mode, day, round)}`
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return
      const other = loadGame(mode, day, answerId, round)
      const mine = stateRef.current
      if (other.solved !== mine.solved || other.guesses.length > mine.guesses.length) {
        stateRef.current = other
        setState(other)
        setStats(getStats(mode))
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [mode, day, answerId, round])

  const addGuess = useCallback(
    (id: number) => {
      const current = stateRef.current
      if (current.solved || current.guesses.includes(id)) return id === answerId
      const correct = id === answerId
      const next: GameState = { ...current, guesses: [...current.guesses, id], solved: correct }
      commit(next)
      if (correct) {
        setStats(recordWin(mode, day, next.guesses.length))
        notifyProgress()
      }
      return correct
    },
    [mode, day, answerId, commit],
  )

  const setExtra = useCallback(
    (patch: Record<string, unknown>) => {
      const current = stateRef.current
      commit({ ...current, extra: { ...current.extra, ...patch } })
    },
    [commit],
  )

  return { state, guesses: state.guesses, solved: state.solved, stats, addGuess, setExtra }
}

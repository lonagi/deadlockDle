import { useCallback, useEffect, useState } from 'react'
import { dayIndex, msUntilReset } from './daily'
import { keys, readJSON, writeJSON } from './storage'
import { getStats, recordWin, type ModeStats } from './stats'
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

export function loadGame(mode: ModeId, day: number, answerId: number): GameState {
  const stored = readJSON<GameState | null>(keys.game(mode, day), null)
  if (!stored || stored.answerId !== answerId || !Array.isArray(stored.guesses)) return freshState(answerId)
  return { ...freshState(answerId), ...stored, extra: stored.extra ?? {} }
}

/** True if today's puzzle of this mode is solved (used by the mode nav / home page). */
export function isSolved(mode: ModeId, day: number): boolean {
  return readJSON<GameState | null>(keys.game(mode, day), null)?.solved === true
}

/** Current puzzle index; re-renders automatically at the daily reset. */
export function useToday(): number {
  const [day, setDay] = useState(() => dayIndex())
  useEffect(() => {
    const timer = window.setTimeout(() => setDay(dayIndex()), msUntilReset() + 250)
    const onFocus = () => setDay(dayIndex())
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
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

export function useDailyGame(mode: ModeId, day: number, answerId: number): DailyGame {
  const [state, setState] = useState<GameState>(() => loadGame(mode, day, answerId))
  const [stats, setStats] = useState<ModeStats>(() => getStats(mode))

  // Reload when the day/answer changes (midnight rollover or navigation between modes).
  const [loadedFor, setLoadedFor] = useState(`${mode}:${day}:${answerId}`)
  const currentKey = `${mode}:${day}:${answerId}`
  if (loadedFor !== currentKey) {
    setLoadedFor(currentKey)
    setState(loadGame(mode, day, answerId))
    setStats(getStats(mode))
  }

  const addGuess = useCallback(
    (id: number) => {
      const current = loadGame(mode, day, answerId)
      if (current.solved || current.guesses.includes(id)) return id === answerId
      const correct = id === answerId
      const next: GameState = { ...current, guesses: [...current.guesses, id], solved: correct }
      writeJSON(keys.game(mode, day), next)
      setState(next)
      if (correct) setStats(recordWin(mode, day, next.guesses.length))
      return correct
    },
    [mode, day, answerId],
  )

  const setExtra = useCallback(
    (patch: Record<string, unknown>) => {
      const current = loadGame(mode, day, answerId)
      const next: GameState = { ...current, extra: { ...current.extra, ...patch } }
      writeJSON(keys.game(mode, day), next)
      setState(next)
    },
    [mode, day, answerId],
  )

  return { state, guesses: state.guesses, solved: state.solved, stats, addGuess, setExtra }
}

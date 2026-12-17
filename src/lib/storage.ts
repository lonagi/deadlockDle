// Versioned localStorage helpers. All game progress lives in the browser.

const PREFIX = 'ddle:v1:'

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  const store = safeStorage()
  if (!store) return fallback
  try {
    const raw = store.getItem(PREFIX + key)
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJSON(key: string, value: unknown): void {
  const store = safeStorage()
  if (!store) return
  try {
    store.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* quota or private mode: progress just won't persist */
  }
}

export function removeKey(key: string): void {
  safeStorage()?.removeItem(PREFIX + key)
}

export const keys = {
  /** Game state of one puzzle: round 0 keeps the original key (the daily puzzle). */
  game: (mode: string, day: number, round = 0) => (round > 0 ? `game:${mode}:${day}:r${round}` : `game:${mode}:${day}`),
  /** Which round of the day the player is on in a mode. */
  round: (mode: string, day: number) => `round:${mode}:${day}`,
  stats: (mode: string) => `stats:${mode}`,
  settings: () => 'settings',
  seenHelp: (mode: string) => `help:${mode}`,
  /** Challenges the player picked last time on a mode's start card (pre-selected next day). */
  lastChallenges: (mode: string) => `challenges:${mode}`,
}

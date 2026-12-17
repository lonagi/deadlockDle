import { useCallback, useSyncExternalStore } from 'react'
import { readJSON, writeJSON } from './storage'

/** One volume for every voice line on the site (Voice and Quote modes share it). */
const KEY = 'voice:volume'
const EVENT = 'ddle:volume'
export const DEFAULT_VOLUME = 0.8

const clamp = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_VOLUME)

/** In-memory value (read from storage once), so the slider works even when storage is blocked. */
let current: number | null = null

export function getVolume(): number {
  if (current === null) current = clamp(readJSON<unknown>(KEY, DEFAULT_VOLUME))
  return current
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  return () => window.removeEventListener(EVENT, cb)
}

/** [volume 0–1, setVolume] — persisted and kept in sync between components. */
export function useVolume(): [number, (v: number) => void] {
  const volume = useSyncExternalStore(subscribe, getVolume, () => DEFAULT_VOLUME)
  const set = useCallback((v: number) => {
    current = clamp(v)
    writeJSON(KEY, current)
    window.dispatchEvent(new Event(EVENT))
  }, [])
  return [volume, set]
}

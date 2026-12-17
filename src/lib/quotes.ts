// Voice lines live in public/data/quotes.json (thousands of lines — too big for the JS bundle).
// They are fetched once, on demand, and cached for the whole session.
import { useEffect, useState } from 'react'
import type { Quote } from '../data/types'
import { asset } from './assets'
import { QUOTES_PATH } from '../data'

type QuotesByHero = Record<string, Quote[]>

let loaded: QuotesByHero | null = null
let pending: Promise<QuotesByHero> | null = null

export function loadQuotes(): Promise<QuotesByHero> {
  if (loaded) return Promise.resolve(loaded)
  if (!pending) {
    // QUOTES_PATH carries the content hash, so a deploy never pairs new heroes.json with a cached old file.
    pending = fetch(asset(QUOTES_PATH))
      .then((r) => {
        if (!r.ok) throw new Error(`quotes.json: HTTP ${r.status}`)
        return r.json() as Promise<{ heroes?: QuotesByHero }>
      })
      .then((file) => {
        loaded = file.heroes ?? {}
        return loaded
      })
      .catch((err) => {
        pending = null // allow a retry on the next call
        throw err
      })
  }
  return pending
}

export interface HeroQuotes {
  /** All voice lines of the hero (null while loading or after an error). */
  quotes: Quote[] | null
  error: boolean
  retry: () => void
}

/** Voice lines of one hero; synchronous once the file has been loaded. */
export function useHeroQuotes(heroId: number | null | undefined, enabled = true): HeroQuotes {
  const [, setTick] = useState(0)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled || loaded) return
    let alive = true
    loadQuotes().then(
      () => alive && setTick((n) => n + 1),
      () => alive && setError(true),
    )
    return () => {
      alive = false
    }
  }, [enabled, attempt])

  return {
    quotes: loaded && heroId != null ? (loaded[String(heroId)] ?? []) : null,
    error: !loaded && error,
    retry: () => {
      setError(false)
      setAttempt((n) => n + 1)
    },
  }
}

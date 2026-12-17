// Which heroes/items can be the answer in each mode.
// Must stay identical to poolsFromData() in scripts/gen-schedule.mjs (a test in core.test.ts compares them).
// Quotes live in public/data/quotes.json (loaded at runtime); the pools only need the per-hero counts
// that build-data precomputes (Hero.quoteCount / Hero.voiceCount, same rules as the helpers below).
import type { Hero, Item, Quote } from '../data/types'

export type HeroModeId = 'classic' | 'quote' | 'ability' | 'splash' | 'emoji' | 'voice'
export type ModeId = HeroModeId | 'item'

/** Minimum English voice clips for a hero to be a Voice answer (mirrors MIN_VOICE_CLIPS in gen-schedule.mjs). */
export const MIN_VOICE_CLIPS = 3

/** Quotes that may be shown before the guess: non-empty and not naming the hero (counted by Hero.quoteCount). */
export const usableQuotes = (qs: readonly Quote[]): Quote[] => qs.filter((q) => !q.nameLeak && !!q.text)
/** Usable English voiced lines (other languages would give the hero away instantly; counted by Hero.voiceCount). */
export const voiceQuotes = (qs: readonly Quote[]): Quote[] => usableQuotes(qs).filter((q) => !!q.audio && (q.lang ?? 'en') === 'en')

/**
 * Answer pools per mode. `minVoiceClips` lets the app accept an already-scheduled Voice answer
 * that has fewer clips than new schedules require (so tightening the rule never swaps a live day).
 */
export function poolsFromData(heroes: readonly Hero[], items: readonly Item[], minVoiceClips = MIN_VOICE_CLIPS): Record<ModeId, number[]> {
  const ids = (list: readonly { id: number }[]) => list.map((x) => x.id).sort((a, b) => a - b)
  return {
    classic: ids(heroes),
    quote: ids(heroes.filter((h) => (h.quoteCount ?? 0) > 0)),
    ability: ids(heroes.filter((h) => (h.abilities ?? []).length > 0)),
    splash: ids(heroes.filter((h) => !!h.images && !!(h.images.card || h.images.critical || h.images.gloat))),
    emoji: ids(heroes.filter((h) => (h.emoji ?? []).length >= 5)),
    voice: ids(heroes.filter((h) => (h.voiceCount ?? 0) >= minVoiceClips)),
    item: ids(items),
  }
}

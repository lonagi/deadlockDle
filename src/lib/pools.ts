// Which heroes/items can be the answer in each mode.
// Must stay identical to poolsFromData() in scripts/gen-schedule.mjs (a test compares them).
import type { Hero, Item, Quote } from '../data/types'

export type HeroModeId = 'classic' | 'quote' | 'ability' | 'splash' | 'emoji' | 'voice'
export type ModeId = HeroModeId | 'item'

export const usableQuotes = (h: Hero): Quote[] => (h.quotes ?? []).filter((q) => !q.nameLeak && !!q.text)
export const voiceQuotes = (h: Hero): Quote[] => usableQuotes(h).filter((q) => !!q.audio)

export function poolsFromData(heroes: readonly Hero[], items: readonly Item[]): Record<ModeId, number[]> {
  const ids = (list: readonly { id: number }[]) => list.map((x) => x.id).sort((a, b) => a - b)
  return {
    classic: ids(heroes),
    quote: ids(heroes.filter((h) => usableQuotes(h).length > 0)),
    ability: ids(heroes.filter((h) => (h.abilities ?? []).length > 0)),
    splash: ids(heroes.filter((h) => !!h.images && !!(h.images.card || h.images.critical || h.images.gloat))),
    emoji: ids(heroes.filter((h) => (h.emoji ?? []).length >= 5)),
    voice: ids(heroes.filter((h) => voiceQuotes(h).length > 0)),
    item: ids(items),
  }
}

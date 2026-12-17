/** Normalizes text for search: lowercase, ё→е, no accents/punctuation, single spaces. */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export interface SearchEntry {
  id: number
  /** Strings to match (already normalized or raw — both work). */
  terms: string[]
}

/**
 * Ranks candidates for an autocomplete query:
 * prefix of a term > prefix of any word in a term > substring.
 */
export function searchEntries<T extends SearchEntry>(entries: readonly T[], query: string, limit = 8): T[] {
  const q = normalize(query)
  if (!q) return []
  const scored: { entry: T; score: number }[] = []
  for (const entry of entries) {
    let best = Infinity
    for (const raw of entry.terms) {
      const term = normalize(raw)
      if (!term) continue
      if (term.startsWith(q)) best = Math.min(best, 0)
      else if (term.split(' ').some((w) => w.startsWith(q))) best = Math.min(best, 1)
      else if (term.includes(q)) best = Math.min(best, 2)
    }
    if (best !== Infinity) scored.push({ entry, score: best })
  }
  scored.sort((a, b) => a.score - b.score)
  return scored.slice(0, limit).map((s) => s.entry)
}

/** Exact match of a full name/alias (used when the user presses Enter without picking). */
export function findExact<T extends SearchEntry>(entries: readonly T[], query: string): T | undefined {
  const q = normalize(query)
  if (!q) return undefined
  return entries.find((e) => e.terms.some((t) => normalize(t) === q))
}

// Typed access to the generated dataset (src/data/*.json, built by scripts/build-data.mjs).
// The JSON is validated by the build script, so it is asserted to the interfaces here
// instead of being type-checked structurally (TS widens JSON literals to string/number).
import heroesJson from './heroes.json'
import itemsJson from './items.json'
import type { Hero, HeroesFile, Item, ItemsFile } from './types'

export type * from './types'

const heroesFile = heroesJson as unknown as HeroesFile
const itemsFile = itemsJson as unknown as ItemsFile

/** All playable heroes, sorted by English name. */
export const heroes: Hero[] = heroesFile.heroes
/** All shop items, sorted by tier, category, English name. */
export const items: Item[] = itemsFile.items

export const heroById: ReadonlyMap<number, Hero> = new Map(heroes.map((h) => [h.id, h]))
export const heroBySlug: ReadonlyMap<string, Hero> = new Map(heroes.map((h) => [h.slug, h]))
export const itemById: ReadonlyMap<number, Item> = new Map(items.map((i) => [i.id, i]))
export const itemBySlug: ReadonlyMap<string, Item> = new Map(items.map((i) => [i.slug, i]))

/** Grouped lookups, for callers that prefer `byId.hero.get(6)`. */
export const byId = { hero: heroById, item: itemById } as const
export const bySlug = { hero: heroBySlug, item: itemBySlug } as const

export const dataInfo = {
  heroesGeneratedAt: heroesFile.generatedAt,
  itemsGeneratedAt: itemsFile.generatedAt,
  quotesVersion: heroesFile.quotesVersion,
  sources: heroesFile.sources,
} as const

/**
 * Site-relative path of public/data/quotes.json (a QuotesFile), versioned by its content hash so a
 * deploy never pairs new heroes.json with a cached old quotes file: fetch(asset(QUOTES_PATH)).
 */
export const QUOTES_PATH = `data/quotes.json?v=${heroesFile.quotesVersion}`

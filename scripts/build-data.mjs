#!/usr/bin/env node
// Merges the raw collector outputs into the app dataset and validates it.
//
//   data/raw/api-heroes.json  (scripts/fetch-api.mjs)   heroes, stats, abilities, images
//   data/raw/api-items.json   (scripts/fetch-api.mjs)   shop items
//   data/raw/wiki-heroes.json (scripts/fetch-wiki.mjs)  release date, voice actor, species, codenames, quotes, audio
//   data/raw/emoji.json       (hand-written)            5 emoji hints per hero
//   data/raw/species-overrides.json (hand-curated, optional) species for heroes whose wiki /Lore page has no species category
//   data/raw/hero-traits.json (hand-curated, optional) Classic traits: damage source, ability tags, ultimate category
//
// Output: src/data/heroes.json, src/data/items.json (shapes: src/data/types.ts),
//         public/data/quotes.json (every quote, loaded by the app at runtime — not in the JS bundle; minified),
//         data/raw/curation-todo.md (heroes that still need hand-curated emoji/species).
//
// Usage:
//   node scripts/build-data.mjs            build, validate, write
//   node scripts/build-data.mjs --check    build + validate in memory, fail if src/data/*.json or public/data/quotes.json are stale (writes nothing)
//   node scripts/build-data.mjs --quiet    no coverage table
//
// Output is deterministic: generatedAt is taken from the raw inputs, not from the clock,
// so re-running on unchanged inputs produces byte-identical files.
// Missing hand-curated data (a new hero without emoji or species) is a warning, not an error,
// so the weekly refresh still builds: the hero ships with emoji: [] (left out of Emoji mode)
// and is listed under NEEDS CURATION and in data/raw/curation-todo.md.
// Exit codes: 0 ok, 1 validation failed / stale output / unreadable input.
// Node built-ins only.

import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAW = path.join(ROOT, 'data', 'raw')
const PUBLIC = path.join(ROOT, 'public')
const OUT_DIR = path.join(ROOT, 'src', 'data')
const OUT_HEROES = path.join(OUT_DIR, 'heroes.json')
const OUT_ITEMS = path.join(OUT_DIR, 'items.json')
const OUT_QUOTES = path.join(PUBLIC, 'data', 'quotes.json')
const CURATION_FILE = path.join(RAW, 'curation-todo.md')
/** Remote voice lines (not stored locally) are played straight from the wiki CDN. */
const REMOTE_AUDIO_RE = /^https:\/\/cdn\.deadlock\.wiki\/[^\s"'<>?#\\]+\.mp3$/i

const args = new Set(process.argv.slice(2))
const CHECK = args.has('--check')
const QUIET = args.has('--quiet')

const HERO_TYPES = ['mystic', 'marksman', 'brawler', 'healer', 'assassin']
const GENDERS = ['male', 'female', 'other']
const ITEM_CATEGORIES = ['weapon', 'vitality', 'spirit']
const HERO_IMAGE_KEYS = ['icon', 'card', 'critical', 'gloat', 'vertical', 'minimap', 'background', 'name']
/** Species values the UI has labels for (src/lib/labels.ts SPECIES_LABEL). "Unknown" means: omit species. */
const KNOWN_SPECIES = new Set([
  'Human', 'Undead', 'Ixian', 'Vampire', 'God', 'Construct', 'Robot', 'Creature', 'Animal', 'Beast', 'Werewolf',
  'Spirit', 'Ghost', 'Gargoyle', 'Golem', 'Gorgon', 'Witch', 'Mutant',
])
const REQUIRED_HERO_IMAGES = ['icon', 'card']
// Must match HeroStats in src/data/types.ts (output key order follows this list).
const HERO_STAT_KEYS = [
  'maxHealth', 'healthRegen', 'bulletResist', 'spiritResist', 'maxMoveSpeed', 'sprintSpeed', 'stamina',
  'lightMeleeDamage', 'heavyMeleeDamage', 'dps', 'dpsWithReload', 'bulletDamage', 'pellets', 'damagePerShot',
  'damagePerMagazine', 'clipSize', 'roundsPerSecond', 'reloadTime', 'bulletVelocityM', 'falloffStartM', 'falloffEndM',
]
const QUOTE_LANGS = ['en', 'ja', 'es']
// Must match QuoteContext in src/data/types.ts.
const QUOTE_CONTEXTS = ['featured', 'select', 'unselect', 'upgrade', 'pregame', 'postgame', 'kill', 'killstreak', 'respawn', 'situational']
/** Placeholder gun names the API returns when a hero has no real named gun. */
const PLACEHOLDER_GUN_NAMES = new Set(['gun damage', 'урон от оружия'])

/** Emoji a hero needs to be in Emoji mode (src/lib/pools.ts requires >= 5, the UI shows 5). */
const EMOJI_COUNT = 5

const errors = []
const warnings = []
const dropped = []
/** Hand-curated data a hero still lacks: {kind: 'emoji' | 'species', id, className, name, detail}. */
const curation = []
const error = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)
const drop = (msg) => dropped.push(msg)

// ---------------------------------------------------------------- helpers

async function readJson(file) {
  const full = path.join(RAW, file)
  let text
  try {
    text = await readFile(full, 'utf8')
  } catch (e) {
    throw new Error(`cannot read ${path.relative(ROOT, full)}: ${e.code ?? e.message}. Run the fetch scripts first.`)
  }
  try {
    return JSON.parse(text.replace(/^﻿/, ''))
  } catch (e) {
    throw new Error(`${path.relative(ROOT, full)} is not valid JSON: ${e.message}`)
  }
}

const fileCache = new Map()
/** True if `rel` is a safe relative path to a non-empty file under public/. */
async function publicFileExists(rel) {
  if (typeof rel !== 'string' || !isSafeRelPath(rel)) return false
  if (fileCache.has(rel)) return fileCache.get(rel)
  let ok = false
  try {
    const s = await stat(path.join(PUBLIC, ...rel.split('/')))
    ok = s.isFile() && s.size > 0
  } catch {
    ok = false
  }
  fileCache.set(rel, ok)
  return ok
}

/** Paths come from downloaded data: only allow plain relative paths inside img/ or audio/. */
function isSafeRelPath(rel) {
  return (
    /^(img|audio)\/[A-Za-z0-9._\-/]+$/.test(rel) &&
    !rel.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
  )
}

/** Invisible bidi/format characters that leak in from game localization files (ZWJ is kept: emoji need it). */
const INVISIBLE = /[​‌‎‏‪-‮⁠-⁤⁦-⁩﻿]/g
const str = (v) => {
  if (typeof v !== 'string') return null
  const s = v.replace(INVISIBLE, '').replace(/\r\n?/g, '\n').trim()
  return s || null
}
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function letterStats(text) {
  let latin = 0
  let cyr = 0
  let other = 0
  for (const ch of text) {
    if (/\p{Script=Latin}/u.test(ch)) latin++
    else if (/\p{Script=Cyrillic}/u.test(ch)) cyr++
    else if (/\p{L}/u.test(ch)) other++
  }
  return { latin, cyr, other, total: latin + cyr + other }
}

/**
 * Normalizes a {ru, en} pair from the raw data.
 * - en that is mostly non-Latin (e.g. Japanese) is treated as missing; ru that is neither Cyrillic nor Latin likewise.
 * - one missing language is filled from the other (warned); both missing -> null.
 */
function localized(raw, what, { checkScript = false } = {}) {
  let ru = str(raw?.ru)
  let en = str(raw?.en)
  if (checkScript) {
    if (en) {
      const s = letterStats(en)
      if (s.total > 0 && s.latin / s.total < 0.5) {
        warn(`${what}: English text is not in Latin script (dropped): "${en.slice(0, 30).replace(/\s+/g, " ")}…"`)
        en = null
      }
    }
    if (ru) {
      const s = letterStats(ru)
      if (s.total > 0 && (s.cyr + s.latin) / s.total < 0.5) {
        warn(`${what}: Russian text is neither Cyrillic nor Latin (dropped): "${ru.slice(0, 30).replace(/\s+/g, " ")}…"`)
        ru = null
      } else if (s.total > 20 && s.cyr === 0 && en && ru === en) {
        warn(`${what}: Russian text is untranslated English`)
      }
    }
  }
  if (!ru && !en) return null
  if (!ru) warn(`${what}: no Russian text, using English`)
  if (!en) warn(`${what}: no English text, using Russian`)
  return { ru: ru ?? en, en: en ?? ru }
}

function strArray(v) {
  return Array.isArray(v) ? v.map(str).filter(Boolean) : []
}

/** Lowercased alias forms for search. */
function aliasForms(name) {
  const base = name.toLowerCase().replace(/\s+/g, ' ').trim()
  const out = new Set([base])
  if (base.includes('ё')) out.add(base.replace(/ё/g, 'е'))
  if (base.includes('&')) out.add(base.replace(/\s*&\s*/g, ' and ').replace(/\s+/g, ' '))
  const plain = base
    .replace(/ё/g, 'е')
    .replace(/&/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (plain) out.add(plain)
  for (const form of [...out]) {
    if (form.startsWith('the ') && form.length > 4) out.add(form.slice(4))
  }
  return [...out].filter(Boolean)
}

/**
 * Removes bracketed stage directions that the wiki transcriptions contain
 * ("[Scoffs] they're more interesting dead." -> "They're more interesting dead.",
 *  "You don't think you need me? [Laughter], please." -> "You don't think you need me? Please.").
 */
function stripStageDirections(text) {
  if (typeof text !== 'string' || !/\[[^\][]*\]/.test(text)) return text
  // U+E000 (private use) marks each removal point
  return text
    .replace(/\s*\[[^\][]*\]\s*,?\s*/g, '\uE000')
    .replace(/(^|[^\uE000])\uE000+(\p{L})?/gsu, (m, before, next = '') => {
      const sentenceStart = before === '' || /[.!?…]/.test(before)
      return before + (before === '' ? '' : ' ') + (sentenceStart ? next.toUpperCase() : next)
    })
    .replace(/\s{2,}/g, ' ')
    .trim()
}

// Same generic words as scripts/fetch-wiki.mjs (not a name leak on their own).
const GENERIC_NAME_WORDS = new Set(['the', 'lady', 'nurse', 'king', 'rat', 'grey', 'and', '&'])
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Second-opinion name-leak matchers for quotes. The collector matches whole words only, so it
 * misses plurals ("The Venators will not forget this."); these also accept an -s/-es suffix.
 * Short terms (<= 3 chars) and codenames are case-sensitive, as in the collector.
 */
function nameLeakMatchers(heroNameEn, codenames) {
  const out = []
  const add = (term, caseSensitive) => {
    if (!term || term.length < 2) return
    out.push(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(term)}(?:e?s)?(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu'))
  }
  add(heroNameEn, false)
  for (const part of heroNameEn.split(/[\s&]+/)) {
    if (part && !GENERIC_NAME_WORDS.has(part.toLowerCase())) add(part, part.length <= 3)
  }
  for (const c of codenames) add(c.replace(/_/g, ' '), true)
  return out
}

/**
 * Gender from the wiki infobox "pronouns" field, or null when it is missing/unreadable.
 * The first pronoun set decides. "They/Them" stays 'other' unless it only stands for a duo whose
 * members share one gender ("They/Them; He/Him (Mo); He/Him (Krill)" -> male).
 * "They/Them; He/Him (Henry); She/Her (Savannah)" -> other.
 */
function genderFromPronouns(pronouns) {
  const sets = String(pronouns ?? '')
    .toLowerCase()
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!sets.length) return null
  const kind = (s) => (/\bthey\b/.test(s) ? 'other' : /\bshe\b/.test(s) ? 'female' : /\bhe\b/.test(s) ? 'male' : null)
  const first = kind(sets[0])
  if (first !== 'other') return first
  const members = sets.slice(1).filter((s) => /\(.+\)/.test(s)).map(kind)
  if (members.length >= 2 && members[0] && members[0] !== 'other' && members.every((m) => m === members[0])) return members[0]
  return 'other'
}

/**
 * Wiki pronouns win over the API gender: the API field is wrong for some heroes
 * (it reports Calico, "She/Her", as male). The API value is the fallback when the wiki has none.
 */
function genderFrom(apiGender, pronouns, what) {
  const api = apiGender === 'male' || apiGender === 'female' ? apiGender : null
  const wiki = genderFromPronouns(pronouns)
  if (wiki && api && wiki !== api) warn(`${what}: API gender "${api}" contradicts wiki pronouns "${pronouns}" -> ${wiki} (wiki wins)`)
  else if (wiki && !api) warn(`${what}: API gender is ${JSON.stringify(apiGender)}, using wiki pronouns "${pronouns}" -> ${wiki}`)
  else if (!wiki && !api) warn(`${what}: no API gender and no wiki pronouns -> other`)
  return wiki ?? api ?? 'other'
}

function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function maxIso(...values) {
  const valid = values.filter((v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)))
  if (!valid.length) return null
  return valid.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b))
}

// ---------------------------------------------------------------- heroes

async function buildHero(api, wiki, emoji, speciesOverride) {
  const label = `hero ${api.id} (${api.slug ?? api.className})`

  const name = localized(api.name, `${label} name`)
  if (!name) error(`${label}: has neither a Russian nor an English name`)

  const heroType = str(api.heroType)
  if (!HERO_TYPES.includes(heroType)) error(`${label}: unknown heroType ${JSON.stringify(api.heroType)} (expected ${HERO_TYPES.join('/')}; update HeroType in src/data/types.ts)`)

  const complexity = num(api.complexity)
  if (complexity == null) error(`${label}: complexity is missing`)

  const gender = genderFrom(api.gender, wiki?.pronouns, label)
  if (!GENDERS.includes(gender)) error(`${label}: bad gender ${gender}`)

  // ---- images: keep only files that exist
  const images = {}
  for (const key of HERO_IMAGE_KEYS) {
    const rel = api.images?.[key]
    if (!rel) continue
    if (await publicFileExists(rel)) images[key] = rel
    else drop(`${label}: image ${key} "${rel}" not found under public/`)
  }
  for (const key of REQUIRED_HERO_IMAGES) {
    if (!images[key]) error(`${label}: required image "${key}" is missing (expected a file under public/)`)
  }

  // ---- abilities
  const abilities = []
  for (const a of [...(api.abilities ?? [])].sort((x, y) => (x.slot ?? 0) - (y.slot ?? 0))) {
    const aLabel = `${label} ability slot ${a.slot}`
    const aName = localized(a.name, `${aLabel} name`)
    if (!aName) {
      error(`${aLabel}: has no name`)
      continue
    }
    if (!(await publicFileExists(a.icon))) {
      error(`${aLabel} (${aName.en}): icon "${a.icon}" not found under public/`)
      continue
    }
    const ability = {
      slot: a.slot,
      className: a.className,
      name: aName,
      abilityType: a.abilityType === 'ultimate' ? 'ultimate' : 'signature',
    }
    if (a.alt) {
      // alternate-form ability (e.g. Silver's werewolf form): slot 5+, replaces main slot `altOf`
      if (!Number.isInteger(a.slot) || a.slot < 5) error(`${aLabel} (${aName.en}): alternate-form abilities need slot >= 5`)
      ability.alt = true
      if ([1, 2, 3, 4].includes(a.altOf)) ability.altOf = a.altOf
      else warn(`${aLabel} (${aName.en}): alternate-form ability without a valid altOf (${JSON.stringify(a.altOf)})`)
      const form = localized(a.form, `${aLabel} form`)
      if (form) ability.form = form
      else warn(`${aLabel} (${aName.en}): alternate-form ability without a form label (FORM_LABELS in scripts/fetch-api.mjs)`)
    }
    const description = localized(a.description, `${aLabel} (${aName.en}) description`, { checkScript: true })
    if (description) ability.description = description
    else drop(`${aLabel} (${aName.en}): no description in either language`)
    const quip = localized(a.quip, `${aLabel} quip`)
    if (quip) ability.quip = quip
    const cooldown = num(a.cooldown)
    if (cooldown != null && cooldown > 0) ability.cooldown = cooldown
    ability.icon = a.icon
    abilities.push(ability)
  }
  // 4 main abilities (slots 1-4, exactly once each) + any number of alternate-form abilities (slot 5+)
  const mainSlots = abilities.filter((a) => !a.alt).map((a) => a.slot)
  if (mainSlots.length !== 4 || new Set(mainSlots).size !== 4 || ![1, 2, 3, 4].every((s) => mainSlots.includes(s))) {
    error(`${label}: needs 4 main abilities (slots 1-4) with existing icon files, has ${mainSlots.length} [slots ${mainSlots.join(',')}]`)
  }
  const allSlots = abilities.map((a) => a.slot)
  if (new Set(allSlots).size !== allSlots.length) error(`${label}: duplicate ability slots [${allSlots.join(',')}]`)

  // ---- stats: numbers only
  const stats = {}
  for (const k of HERO_STAT_KEYS) {
    const n = num(api.stats?.[k])
    if (n != null) stats[k] = n
  }
  for (const k of Object.keys(api.stats ?? {})) {
    if (!HERO_STAT_KEYS.includes(k)) warn(`${label}: unknown stat "${k}" skipped (add it to HeroStats in src/data/types.ts and HERO_STAT_KEYS)`)
  }
  if (stats.maxHealth == null) error(`${label}: stats.maxHealth is missing`)

  // ---- weapon / gun
  const weapon = localized(api.weapon, `${label} weapon`)
  if (!weapon) drop(`${label}: weapon style (gun_tag) is null in the API -> weapon: null`)
  let gunName = localized(api.gun?.name, `${label} gun name`)
  if (gunName && (PLACEHOLDER_GUN_NAMES.has(gunName.en.toLowerCase()) || PLACEHOLDER_GUN_NAMES.has(gunName.ru.toLowerCase()))) {
    drop(`${label}: gun name "${gunName.en}" is an API placeholder, omitted`)
    gunName = null
  }

  // ---- texts
  const tags = { ru: strArray(api.tags?.ru), en: strArray(api.tags?.en) }
  if (!tags.ru.length && tags.en.length) tags.ru = [...tags.en]
  if (!tags.en.length && tags.ru.length) tags.en = [...tags.ru]
  const role = localized(api.role, `${label} role`, { checkScript: true })
  const playstyle = localized(api.playstyle, `${label} playstyle`, { checkScript: true })
  const lore = localized(api.lore, `${label} lore`, { checkScript: true })
  if (!lore) drop(`${label}: lore not available in Russian or English -> lore: null`)

  // ---- wiki
  if (!wiki) warn(`${label}: no wiki entry (release date, quotes, voice lines missing)`)
  let releaseDate = str(wiki?.releaseDate)
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    warn(`${label}: bad releaseDate "${releaseDate}" -> null`)
    releaseDate = null
  }
  const voiceActor = str(wiki?.voiceActor)
  // species: wiki /Lore categories first (sourced); the curated override only fills heroes without one
  let species = strArray(wiki?.species)
  if (speciesOverride) {
    const ov = strArray(speciesOverride.species).filter((s) => s !== 'Unknown')
    for (const s of ov) if (!KNOWN_SPECIES.has(s)) warn(`${label}: species-overrides value "${s}" has no UI label (add it to SPECIES_LABEL in src/lib/labels.ts)`)
    if (species.length && ov.length && ov.join('+') !== species.join('+')) {
      warn(`${label}: species-overrides ${ov.join('+')} ignored, wiki categories say ${species.join('+')}`)
    } else if (!species.length && ov.length) {
      species = ov
    }
  }
  // An override entry (even ["Unknown"]) counts as curated; otherwise a hero without species needs one.
  const curate = (kind, detail) =>
    curation.push({ kind, id: api.id, className: api.className ?? null, name: name?.en ?? api.slug ?? String(api.id), detail })
  if (!species.length && !speciesOverride) {
    warn(`${label}: no species (wiki /Lore page has no species category, no entry in data/raw/species-overrides.json)`)
    curate('species', 'no species category on the wiki /Lore page')
  }

  // quotes: dedupe by text within the hero, keep first occurrence (merge audio from duplicates)
  const quotes = []
  const byText = new Map()
  const leakRes = name ? nameLeakMatchers(name.en, strArray(wiki?.codenames)) : []
  const strippedDirections = []
  const extraNameLeaks = []
  for (const q of wiki?.quotes ?? []) {
    const rawText = str(q.text)
    const text = str(stripStageDirections(rawText))
    if (!text) continue
    if (text !== rawText) strippedDirections.push(`"${rawText}" -> "${text}"`)
    let nameLeak = !!q.nameLeak
    if (!nameLeak && leakRes.some((re) => re.test(`${text} ${q.originalText ?? ''}`))) {
      extraNameLeaks.push(`"${text}"`)
      nameLeak = true
    }
    const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    // local copy first, else the wiki CDN URL (see the audio policy in scripts/fetch-wiki.mjs)
    let audio = null
    if (q.audioLocal) {
      if (await publicFileExists(q.audioLocal)) audio = q.audioLocal
      else drop(`${label}: audio "${q.audioLocal}" not found under public/ (${q.audioUrl ? 'using the CDN URL' : 'quote kept without audio'})`)
    }
    if (!audio && q.audioUrl) {
      if (typeof q.audioUrl === 'string' && REMOTE_AUDIO_RE.test(q.audioUrl)) audio = q.audioUrl
      else warn(`${label}: unexpected audio URL ${JSON.stringify(q.audioUrl)} ignored (allowed: https://cdn.deadlock.wiki/*.mp3)`)
    }
    const existing = byText.get(key)
    if (existing) {
      if (audio && (!existing.audio || (/^https:/.test(existing.audio) && !/^https:/.test(audio)))) existing.audio = audio
      existing.nameLeak = existing.nameLeak || nameLeak
      existing.abilityLeak = existing.abilityLeak || !!q.abilityLeak
      continue
    }
    const lang = QUOTE_LANGS.includes(q.spokenLanguage) ? q.spokenLanguage : 'en'
    const quote = { text, lang }
    const original = str(stripStageDirections(str(q.originalText)))
    if (original && lang !== 'en') quote.original = original
    if (QUOTE_CONTEXTS.includes(q.context)) quote.context = q.context
    else if (q.context) warn(`${label}: unknown quote context "${q.context}" omitted (add it to QuoteContext in src/data/types.ts)`)
    if (audio) quote.audio = audio
    quote.nameLeak = nameLeak
    quote.abilityLeak = !!q.abilityLeak
    byText.set(key, quote)
    quotes.push(quote)
  }
  if (strippedDirections.length) {
    warn(`${label}: stage directions removed from ${strippedDirections.length} quote(s), e.g. ${strippedDirections.slice(0, 2).join('; ')}`)
  }
  if (extraNameLeaks.length) {
    warn(`${label}: ${extraNameLeaks.length} quote(s) name the hero in a plural/stem form, flagged nameLeak: ${extraNameLeaks.slice(0, 3).join('; ')}`)
  }

  // ---- emoji (hand-curated): without 5 the hero ships with emoji: [] and is left out of Emoji mode
  let emojiList = Array.isArray(emoji?.emoji) ? emoji.emoji.filter((e) => typeof e === 'string' && e.trim()) : []
  const needEmoji = (detail) => {
    warn(`${label}: ${detail} -> emoji: [] (left out of Emoji mode until curated)`)
    curate('emoji', detail)
    emojiList = []
  }
  if (!emoji) needEmoji('no entry in data/raw/emoji.json')
  else if (emoji.className && emoji.className !== api.className) needEmoji(`data/raw/emoji.json entry has className ${emoji.className}, the API says ${api.className}`)
  else if (emojiList.length < EMOJI_COUNT) needEmoji(`needs ${EMOJI_COUNT} emoji in data/raw/emoji.json, has ${emojiList.length}`)
  else if (emojiList.length > EMOJI_COUNT) {
    warn(`${label}: data/raw/emoji.json has ${emojiList.length} emoji, only the first ${EMOJI_COUNT} are used`)
    emojiList = emojiList.slice(0, EMOJI_COUNT)
  }

  // ---- assemble (key order = output order)
  const hero = {
    id: api.id,
    slug: api.slug,
    className: api.className,
    name: name ?? { ru: '', en: '' },
    aliases: [],
    gender,
    heroType,
    complexity,
    weapon,
  }
  if (gunName) hero.gunName = gunName
  Object.assign(hero, { tags, role, playstyle, lore })
  if (/^#[0-9a-f]{6}$/i.test(api.color ?? '')) hero.color = api.color.toUpperCase()
  hero.stats = stats
  hero.releaseDate = releaseDate
  if (voiceActor) hero.voiceActor = voiceActor
  if (species.length) hero.species = species
  if (wiki?.wikiUrl && /^https:\/\/deadlock\.wiki\//.test(wiki.wikiUrl)) hero.wikiUrl = wiki.wikiUrl
  hero.images = images
  hero.abilities = abilities
  // quotes themselves go to public/data/quotes.json; the bundle only carries the counts the pools need
  // (same rules as usableQuotes / voiceQuotes in src/lib/pools.ts)
  const usable = quotes.filter((q) => !q.nameLeak && q.text)
  hero.quoteCount = usable.length
  hero.voiceCount = usable.filter((q) => q.audio && (q.lang ?? 'en') === 'en').length
  hero.emoji = emojiList

  return {
    hero,
    quotes,
    primaryAliases: name ? [...new Set([...aliasForms(name.en), ...aliasForms(name.ru)])] : [],
    codenameAliases: strArray(wiki?.codenames).flatMap((c) => aliasForms(c.replace(/_/g, ' '))),
  }
}

function assignAliases(built) {
  // alias -> set of hero ids that claim it as a primary (name-derived) alias
  const primaryOwner = new Map()
  for (const b of built) {
    for (const a of b.primaryAliases) {
      if (!primaryOwner.has(a)) primaryOwner.set(a, new Set())
      primaryOwner.get(a).add(b.hero.id)
    }
  }
  for (const [alias, owners] of primaryOwner) {
    if (owners.size > 1) error(`alias "${alias}" (from hero names) is shared by heroes ${[...owners].join(', ')}`)
  }
  // codenames: drop any that collide with another hero's alias
  const codeOwner = new Map()
  for (const b of built) {
    for (const a of new Set(b.codenameAliases)) {
      if (!codeOwner.has(a)) codeOwner.set(a, new Set())
      codeOwner.get(a).add(b.hero.id)
    }
  }
  for (const b of built) {
    const own = new Set(b.primaryAliases)
    for (const a of new Set(b.codenameAliases)) {
      if (own.has(a)) continue
      const primaryElsewhere = [...(primaryOwner.get(a) ?? [])].filter((id) => id !== b.hero.id)
      const codeElsewhere = [...(codeOwner.get(a) ?? [])].filter((id) => id !== b.hero.id)
      if (primaryElsewhere.length || codeElsewhere.length) {
        drop(`hero ${b.hero.slug}: codename alias "${a}" collides with hero ${[...primaryElsewhere, ...codeElsewhere].join(', ')}, dropped`)
        continue
      }
      own.add(a)
    }
    b.hero.aliases = [...own]
  }
  // final collision check across heroes (name collisions were already reported above)
  const seen = new Map()
  for (const b of built) {
    for (const a of b.hero.aliases) {
      const other = seen.get(a)
      const reported = (primaryOwner.get(a)?.size ?? 0) > 1
      if (other != null && other !== b.hero.id && !reported) error(`alias "${a}" is used by heroes ${other} and ${b.hero.id}`)
      seen.set(a, b.hero.id)
    }
  }
}

// ---------------------------------------------------------------- items

async function buildItem(raw) {
  const label = `item ${raw.id} (${raw.slug ?? raw.className})`
  const name = localized(raw.name, `${label} name`)
  if (!name) {
    error(`${label}: has neither a Russian nor an English name`)
    return null
  }
  if (!ITEM_CATEGORIES.includes(raw.category)) {
    error(`${label}: unknown category ${JSON.stringify(raw.category)} (update ItemCategory in src/data/types.ts)`)
    return null
  }
  const tier = num(raw.tier)
  const cost = num(raw.cost)
  if (tier == null || tier < 1) error(`${label}: bad tier ${JSON.stringify(raw.tier)}`)
  if (cost == null || cost < 0) error(`${label}: bad cost ${JSON.stringify(raw.cost)}`)

  // Some items have no glyph: the API then repeats the shop art as "image" (Juggernaut, Indomitable),
  // and the collector stores both under one path. That is shop art, not a glyph.
  const glyph = raw.icon && raw.icon !== raw.shopImage && (await publicFileExists(raw.icon)) ? raw.icon : null
  const shop = raw.shopImage && (await publicFileExists(raw.shopImage)) ? raw.shopImage : null
  if (raw.icon && raw.icon !== raw.shopImage && !glyph) drop(`${label}: icon "${raw.icon}" not found under public/`)
  if (raw.shopImage && !shop) drop(`${label}: shop image "${raw.shopImage}" not found under public/`)
  if (!glyph && !shop) {
    drop(`${label} "${name.en}": no image file at all -> item dropped`)
    return null
  }

  const item = {
    id: raw.id,
    slug: raw.slug,
    className: raw.className,
    name,
    category: raw.category,
    tier,
    cost,
    isActive: !!raw.isActive,
  }
  const description = localized(raw.description, `${label} description`, { checkScript: true })
  if (description) item.description = description
  item.stats = (raw.stats ?? [])
    .map((s) => {
      const text = str(s.text)
      const lbl = localized(s.label, `${label} stat ${s.key}`)
      return text && lbl ? { text, label: lbl, elevated: !!s.elevated } : null
    })
    .filter(Boolean)
  item.components = strArray(raw.components)
  item.upgradesTo = strArray(raw.upgradesTo)
  item.icon = glyph ?? shop
  item.iconKind = glyph ? 'glyph' : 'shop'
  if (shop) item.shopImage = shop
  return item
}

// ---------------------------------------------------------------- final validation

async function validatePaths(heroes, items, quotesById) {
  const refs = []
  for (const h of heroes) {
    for (const [k, v] of Object.entries(h.images)) refs.push([`hero ${h.slug} images.${k}`, v])
    for (const a of h.abilities) refs.push([`hero ${h.slug} ability ${a.slot} icon`, a.icon])
    for (const q of quotesById.get(h.id) ?? []) {
      if (!q.audio) continue
      // remote (wiki CDN) URLs were checked against REMOTE_AUDIO_RE; every local file must exist
      if (/^https:\/\//.test(q.audio)) {
        if (!REMOTE_AUDIO_RE.test(q.audio)) error(`hero ${h.slug} quote audio: unexpected URL ${JSON.stringify(q.audio)}`)
      } else refs.push([`hero ${h.slug} quote audio`, q.audio])
    }
  }
  for (const it of items) {
    refs.push([`item ${it.slug} icon`, it.icon])
    if (it.shopImage) refs.push([`item ${it.slug} shopImage`, it.shopImage])
  }
  for (const [what, rel] of refs) {
    if (!(await publicFileExists(rel))) error(`${what}: "${rel}" does not exist under public/ (or is not a safe relative path)`)
  }
  return refs.length
}

function validateUnique(list, key, what) {
  const seen = new Map()
  for (const x of list) {
    const v = x[key]
    if (v == null || v === '') error(`${what} with empty ${key}: ${JSON.stringify(x.name ?? x.id)}`)
    else if (seen.has(v)) error(`duplicate ${what} ${key} ${JSON.stringify(v)}`)
    seen.set(v, true)
  }
}

function validateItemRefs(items) {
  const slugs = new Set(items.map((i) => i.slug))
  for (const it of items) {
    const before = it.components.length + it.upgradesTo.length
    it.components = it.components.filter((s) => slugs.has(s))
    it.upgradesTo = it.upgradesTo.filter((s) => slugs.has(s))
    const removed = before - it.components.length - it.upgradesTo.length
    if (removed) drop(`item ${it.slug}: ${removed} component/upgrade reference(s) to non-shop items removed`)
  }
  const names = new Map()
  for (const it of items) {
    for (const lang of ['ru', 'en']) {
      const k = `${lang}:${it.name[lang].toLowerCase()}`
      if (names.has(k)) error(`items ${names.get(k)} and ${it.slug} share the ${lang} name "${it.name[lang]}"`)
      names.set(k, it.slug)
    }
  }
}

// ---------------------------------------------------------------- report

function pad(s, n) {
  s = String(s)
  return s.length >= n ? s : s + ' '.repeat(n - s.length)
}

const isRemote = (audio) => typeof audio === 'string' && /^https:\/\//.test(audio)

function coverageTable(heroes, quotesById) {
  const quotesOf = (h) => quotesById.get(h.id) ?? []
  const rows = heroes.map((h) => {
    const usable = quotesOf(h).filter((q) => !q.nameLeak)
    return {
      hero: h.name.en,
      quotes: `${usable.length}/${quotesOf(h).length}`,
      voice: h.voiceCount,
      local: usable.filter((q) => q.audio && !isRemote(q.audio)).length,
      abil: h.abilities.length,
      release: h.releaseDate ?? '-',
      va: h.voiceActor ? 'y' : '-',
      species: h.species ? h.species.join('+') : '-',
      role: h.role ? 'y' : '-',
      lore: h.lore ? 'y' : '-',
      weapon: h.weapon ? 'y' : '-',
      gun: h.gunName ? 'y' : '-',
      desc: h.abilities.filter((a) => a.description).length,
      imgs: Object.keys(h.images).length,
      emoji: h.emoji.join(''),
    }
  })
  const cols = ['hero', 'quotes', 'voice', 'local', 'abil', 'release', 'va', 'species', 'role', 'lore', 'weapon', 'gun', 'desc', 'imgs', 'emoji']
  const width = Object.fromEntries(cols.map((c) => [c, Math.max(c.length, ...rows.map((r) => String(r[c]).length))]))
  const line = (r) => cols.map((c) => pad(r[c], width[c])).join('  ')
  console.log(
    '\nCoverage (quotes = usable/total, voice = usable English quotes with audio, local = usable quotes with a local audio file,' +
      ' abil = abilities incl. alternate forms, desc = abilities with description):',
  )
  console.log(line(Object.fromEntries(cols.map((c) => [c, c]))))
  console.log(cols.map((c) => '-'.repeat(width[c])).join('  '))
  for (const r of rows) console.log(line(r))
  const n = heroes.length
  const count = (f) => heroes.filter(f).length
  console.log(
    `\nTotals: ${n} heroes | with usable quotes ${count((h) => h.quoteCount > 0)}/${n}` +
      ` | with English voice audio ${count((h) => h.voiceCount > 0)}/${n}` +
      ` | releaseDate ${count((h) => h.releaseDate)}/${n} | voiceActor ${count((h) => h.voiceActor)}/${n}` +
      ` | species ${count((h) => h.species)}/${n} | role ${count((h) => h.role)}/${n} | lore ${count((h) => h.lore)}/${n}` +
      ` | weapon ${count((h) => h.weapon)}/${n} | gunName ${count((h) => h.gunName)}/${n} | emoji ${count((h) => h.emoji.length === 5)}/${n}`,
  )
  const quotes = heroes.flatMap(quotesOf)
  const voiced = quotes.filter((q) => q.audio)
  console.log(
    `Quotes: ${quotes.length} total, ${quotes.filter((q) => !q.nameLeak).length} usable (no name leak), ` +
      `${quotes.filter((q) => q.nameLeak).length} nameLeak, ${quotes.filter((q) => q.abilityLeak).length} abilityLeak, ` +
      `${voiced.length} with audio (${voiced.filter((q) => !isRemote(q.audio)).length} local, ${voiced.filter((q) => isRemote(q.audio)).length} wiki CDN), ` +
      `${heroes.reduce((s, h) => s + h.voiceCount, 0)} usable English voiced`,
  )
  const alts = heroes.flatMap((h) => h.abilities.filter((a) => a.alt).map((a) => `${h.name.en}: ${a.name.en}`))
  console.log(`Abilities: ${heroes.reduce((s, h) => s + h.abilities.length, 0)} (${alts.length} alternate-form${alts.length ? `: ${alts.join(', ')}` : ''})`)
}

function sortedCuration(kind) {
  return curation
    .filter((c) => c.kind === kind)
    .sort((a, b) => compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || a.id - b.id)
}

/** data/raw/curation-todo.md: deterministic (no timestamps), so an unchanged dataset gives no diff. */
function curationMarkdown() {
  const who = (c) => `**${c.name}** (id ${c.id}${c.className ? `, \`${c.className}\`` : ''})`
  const lines = [
    '## Dataset curation',
    '',
    '_Generated by `node scripts/build-data.mjs` on every run; do not edit by hand._',
    '',
  ]
  if (!curation.length) {
    lines.push('Nothing to do: every hero has 5 emoji and a species.')
    return lines.join('\n') + '\n'
  }
  lines.push('These heroes ship without hand-curated data. The dataset still builds; fill the gaps and re-run `npm run data`.')
  const emoji = sortedCuration('emoji')
  if (emoji.length) {
    lines.push('', '### Emoji: `data/raw/emoji.json`', '')
    lines.push(`Add ${EMOJI_COUNT} emoji (vaguest first) with the hero's \`id\` and \`className\`. Until then the hero is left out of Emoji mode.`, '')
    for (const c of emoji) lines.push(`- ${who(c)}: ${c.detail}`)
  }
  const species = sortedCuration('species')
  if (species.length) {
    lines.push('', '### Species: `data/raw/species-overrides.json`', '')
    lines.push('Add `"<English name>": { "species": ["..."] }` (a value from `SPECIES_LABEL` in `src/lib/labels.ts`, or `["Unknown"]` to leave it blank in Classic mode).', '')
    for (const c of species) lines.push(`- ${who(c)}: ${c.detail}`)
  }
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------- main

async function main() {
  const [apiHeroes, apiItems, wikiHeroes, emojiData] = await Promise.all([
    readJson('api-heroes.json'),
    readJson('api-items.json'),
    readJson('wiki-heroes.json'),
    readJson('emoji.json'),
  ])
  if (!Array.isArray(apiHeroes.heroes)) throw new Error('data/raw/api-heroes.json: "heroes" array missing')
  if (!Array.isArray(apiItems.items)) throw new Error('data/raw/api-items.json: "items" array missing')
  if (!Array.isArray(wikiHeroes.heroes)) throw new Error('data/raw/wiki-heroes.json: "heroes" array missing')
  if (!Array.isArray(emojiData.heroes)) throw new Error('data/raw/emoji.json: "heroes" array missing')

  // join keys: id first, className as a cross-check
  const wikiById = new Map(wikiHeroes.heroes.map((w) => [w.id, w]))
  const emojiById = new Map(emojiData.heroes.map((e) => [e.id, e]))
  const apiIds = new Set(apiHeroes.heroes.map((h) => h.id))
  for (const w of wikiHeroes.heroes) if (!apiIds.has(w.id)) warn(`wiki hero ${w.id} (${w.name}) is not in the API pool, ignored`)
  for (const e of emojiData.heroes) if (!apiIds.has(e.id)) warn(`emoji hero ${e.id} (${e.nameEn}) is not in the API pool, ignored`)
  // optional, keyed by English hero name
  const speciesData = await readJson('species-overrides.json').catch((e) => {
    warn(`species overrides not used: ${e.message}`)
    return null
  })
  const speciesByName = new Map(Object.entries(speciesData?.heroes ?? {}))
  const apiNames = new Set(apiHeroes.heroes.map((h) => h.name?.en))
  for (const n of speciesByName.keys()) if (!apiNames.has(n)) warn(`species-overrides hero "${n}" is not in the API pool, ignored`)

  // ---- heroes
  validateUnique(apiHeroes.heroes, 'id', 'hero')
  validateUnique(apiHeroes.heroes, 'slug', 'hero')
  validateUnique(apiHeroes.heroes, 'className', 'hero')
  const built = []
  for (const api of apiHeroes.heroes) {
    let wiki = wikiById.get(api.id)
    if (wiki && wiki.className && wiki.className !== api.className) {
      error(`hero ${api.id}: wiki className ${wiki.className} != API ${api.className}`)
      wiki = null
    }
    built.push(await buildHero(api, wiki, emojiById.get(api.id), speciesByName.get(api.name?.en)))
  }
  assignAliases(built)
  const heroes = built
    .map((b) => b.hero)
    .sort((a, b) => compareStrings(a.name.en.toLowerCase(), b.name.en.toLowerCase()) || a.id - b.id)
  if (!heroes.length) error('no heroes built')

  // ---- hand-curated Classic traits (data/raw/hero-traits.json, keyed by className):
  // damage source (from real build data), what the abilities do (tags), ultimate category.
  const traitsData = await readJson('hero-traits.json').catch((e) => {
    warn(`hero traits not used: ${e.message}`)
    return null
  })
  const TRAIT_DAMAGE = ['bullet', 'spirit', 'hybrid']
  const TRAIT_TAGS = ['mobility', 'cc', 'heal', 'shield', 'stealth', 'summon', 'zone', 'buff', 'execute']
  const TRAIT_ULT = ['damage', 'cc', 'mobility', 'support', 'transform', 'utility']
  for (const h of heroes) {
    const t = traitsData?.heroes?.[h.className]
    if (!t) {
      warn(`${h.name.en}: no entry in data/raw/hero-traits.json (Classic shows "?")`)
      curation.push({ kind: 'traits', id: h.id, className: h.className, name: h.name.en, detail: 'no damage / ability tags / ultimate in hero-traits.json' })
      continue
    }
    if (TRAIT_DAMAGE.includes(t.damage)) h.damage = t.damage
    else error(`${h.name.en}: hero-traits damage "${t.damage}" is not one of ${TRAIT_DAMAGE.join('/')}`)
    const tags = strArray(t.abilityTags)
    for (const tag of tags) if (!TRAIT_TAGS.includes(tag)) error(`${h.name.en}: hero-traits tag "${tag}" is not in the vocabulary`)
    h.abilityTags = TRAIT_TAGS.filter((tag) => tags.includes(tag))
    if (TRAIT_ULT.includes(t.ultimate)) h.ultimateType = t.ultimate
    else error(`${h.name.en}: hero-traits ultimate "${t.ultimate}" is not one of ${TRAIT_ULT.join('/')}`)
  }
  if (traitsData) {
    const known = new Set(heroes.map((h) => h.className))
    for (const cn of Object.keys(traitsData.heroes ?? {})) if (!known.has(cn)) warn(`hero-traits entry ${cn} is not a playable hero, ignored`)
  }

  // ---- items
  validateUnique(apiItems.items, 'id', 'item')
  validateUnique(apiItems.items, 'slug', 'item')
  const items = []
  for (const raw of apiItems.items) {
    const it = await buildItem(raw)
    if (it) items.push(it)
  }
  validateItemRefs(items)
  items.sort(
    (a, b) =>
      a.tier - b.tier ||
      ITEM_CATEGORIES.indexOf(a.category) - ITEM_CATEGORIES.indexOf(b.category) ||
      compareStrings(a.name.en.toLowerCase(), b.name.en.toLowerCase()),
  )
  if (!items.length) error('no items built')

  // quotes by hero id (string keys, ascending id) -> public/data/quotes.json
  const quotesById = new Map(built.map((b) => [b.hero.id, b.quotes]))
  const refCount = await validatePaths(heroes, items, quotesById)
  const quotesFile = {
    generatedAt: maxIso(wikiHeroes.generatedAt),
    heroes: Object.fromEntries([...quotesById].sort(([a], [b]) => a - b).map(([id, qs]) => [String(id), qs])),
  }
  // minified: ~1 MB pretty-printed; fetched once by the app, gzip on GitHub Pages
  const quotesJson = JSON.stringify(quotesFile) + '\n'
  const quotesVersion = createHash('sha1').update(quotesJson).digest('hex').slice(0, 10)

  // ---- output
  const heroesFile = {
    generatedAt: maxIso(apiHeroes.generatedAt, wikiHeroes.generatedAt, emojiData.generatedAt, speciesData?.generatedAt),
    /** Content hash of public/data/quotes.json (cache busting: data/quotes.json?v=<quotesVersion>). */
    quotesVersion,
    sources: {
      api: 'https://api.deadlock-api.com',
      wiki: 'https://deadlock.wiki',
      license: str(wikiHeroes.source?.license) ?? 'The Deadlock Wiki (deadlock.wiki), CC BY-NC-SA 4.0; game content (c) Valve Corporation.',
    },
    heroes,
  }
  const itemsFile = {
    generatedAt: maxIso(apiItems.generatedAt),
    sources: { api: 'https://api.deadlock-api.com' },
    items,
  }
  // lore/playstyle are validated and reported above but not shipped: the app never shows them
  // and they are ~70 KB of the bundle.
  const OMIT_FROM_BUNDLE = new Set(['lore', 'playstyle'])
  const heroesJson = JSON.stringify(heroesFile, (k, v) => (OMIT_FROM_BUNDLE.has(k) ? undefined : v), 2) + '\n'
  const itemsJson = JSON.stringify(itemsFile, null, 2) + '\n'

  // ---- report
  if (warnings.length) {
    console.log(`\nWarnings (${warnings.length}):`)
    for (const w of warnings) console.log(`  - ${w}`)
  }
  if (dropped.length) {
    console.log(`\nDropped / omitted data (${dropped.length}):`)
    for (const d of dropped) console.log(`  - ${d}`)
  }
  if (!QUIET && heroes.length) coverageTable(heroes, quotesById)
  console.log(
    `\nItems: ${items.length}/${apiItems.items.length} kept ` +
      `(${ITEM_CATEGORIES.map((c) => `${c} ${items.filter((i) => i.category === c).length}`).join(', ')}; ` +
      `glyph icon ${items.filter((i) => i.iconKind === 'glyph').length}, shop-art fallback ${items.filter((i) => i.iconKind === 'shop').length}, ` +
      `with description ${items.filter((i) => i.description).length})`,
  )
  console.log(`Checked ${refCount} file references under public/.`)

  if (curation.length) {
    console.log(`\nNEEDS CURATION (${curation.length}, see data/raw/curation-todo.md):`)
    for (const kind of ['emoji', 'species']) {
      for (const c of sortedCuration(kind)) console.log(`  - ${kind}: ${c.name} (id ${c.id}): ${c.detail}`)
    }
  } else {
    console.log('Curation: nothing to do (every hero has 5 emoji and a species).')
  }
  if (!CHECK) await writeFile(CURATION_FILE, curationMarkdown(), 'utf8')

  if (errors.length) {
    console.error(`\nVALIDATION FAILED (${errors.length} error${errors.length > 1 ? 's' : ''}):`)
    for (const e of errors) console.error(`  x ${e}`)
    process.exitCode = 1
    return
  }

  if (CHECK) {
    const stale = []
    for (const [file, json] of [
      [OUT_HEROES, heroesJson],
      [OUT_ITEMS, itemsJson],
      [OUT_QUOTES, quotesJson],
    ]) {
      let current = null
      try {
        current = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n')
      } catch {
        current = null
      }
      if (current !== json) stale.push(path.relative(ROOT, file).replace(/\\/g, '/'))
    }
    if (stale.length) {
      console.error(`\nCHECK FAILED: ${stale.join(', ')} ${stale.length > 1 ? 'are' : 'is'} missing or out of date. Run: node scripts/build-data.mjs`)
      process.exitCode = 1
      return
    }
    console.log(`\nOK (check): ${heroes.length} heroes, ${items.length} items; src/data and public/data/quotes.json are up to date.`)
    return
  }

  await mkdir(OUT_DIR, { recursive: true })
  await mkdir(path.dirname(OUT_QUOTES), { recursive: true })
  await writeFile(OUT_HEROES, heroesJson, 'utf8')
  await writeFile(OUT_ITEMS, itemsJson, 'utf8')
  await writeFile(OUT_QUOTES, quotesJson, 'utf8')
  const kb = (json) => (Buffer.byteLength(json) / 1024).toFixed(0)
  console.log(
    `\nOK: wrote src/data/heroes.json (${heroes.length} heroes, ${kb(heroesJson)} KB), ` +
      `src/data/items.json (${items.length} items, ${kb(itemsJson)} KB) ` +
      `and public/data/quotes.json (${[...quotesById.values()].reduce((n, qs) => n + qs.length, 0)} quotes, ${kb(quotesJson)} KB, version ${quotesVersion}).`,
  )
}

main().catch((e) => {
  console.error(`build-data: ${e.message}`)
  process.exitCode = 1
})

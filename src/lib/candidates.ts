import { heroes, items } from '../data'
import type { Hero, Item } from '../data/types'
import type { Candidate } from '../components/GuessInput'
import type { Lang } from './i18n'

const other = (lang: Lang): Lang => (lang === 'ru' ? 'en' : 'ru')

export function heroCandidate(h: Hero, lang: Lang): Candidate {
  const label = h.name[lang] || h.name[other(lang)]
  const alt = h.name[other(lang)]
  return {
    id: h.id,
    label,
    sublabel: alt && alt !== label ? alt : undefined,
    icon: h.images.icon,
    terms: [h.name.ru, h.name.en, ...(h.aliases ?? [])],
  }
}

export function heroCandidates(lang: Lang, ids?: readonly number[]): Candidate[] {
  const allow = ids ? new Set(ids) : null
  return heroes
    .filter((h) => !allow || allow.has(h.id))
    .map((h) => heroCandidate(h, lang))
    .sort((a, b) => a.label.localeCompare(b.label, lang))
}

export function itemCandidate(it: Item, lang: Lang): Candidate {
  const label = it.name[lang] || it.name[other(lang)]
  const alt = it.name[other(lang)]
  return {
    id: it.id,
    label,
    sublabel: alt && alt !== label ? alt : undefined,
    icon: it.icon,
    terms: [it.name.ru, it.name.en],
  }
}

export function itemCandidates(lang: Lang): Candidate[] {
  return items.map((it) => itemCandidate(it, lang)).sort((a, b) => a.label.localeCompare(b.label, lang))
}

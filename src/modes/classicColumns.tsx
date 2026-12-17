// Classic columns, shared by the Classic mode and the sample board on the home page.
import type { ReactNode } from 'react'
import type { Hero } from '../data/types'
import type { Lang, Localized } from '../lib/i18n'
import { compareDamage, compareExact, compareNumber, compareSet, type Verdict } from '../lib/compare'
import { ABILITY_TAG_LABEL, DAMAGE_LABEL, GENDER_LABEL, ULTIMATE_LABEL, speciesLabel } from '../lib/labels'

export interface Column {
  key: string
  /** Wider column (the ability tags). */
  wide?: boolean
  /** Custom tile content (e.g. tags with the shared ones highlighted). */
  render?: (guess: Hero, answer: Hero, lang: Lang) => ReactNode
  title: Localized
  verdict: (guess: Hero, answer: Hero) => Verdict
  text: (h: Hero, lang: Lang) => string
}

const speciesOf = (h: Hero): string[] => (h.species && h.species.length ? h.species : ['Unknown'])
const weaponKey = (h: Hero): string => h.weapon?.en ?? '—'

export const CLASSIC_COLUMNS: Column[] = [
  {
    key: 'gender',
    title: { ru: 'Пол', en: 'Gender' },
    verdict: (g, a) => compareExact(g.gender, a.gender),
    text: (h, lang) => GENDER_LABEL[h.gender]?.[lang] ?? h.gender,
  },
  {
    key: 'species',
    title: { ru: 'Раса', en: 'Species' },
    verdict: (g, a) => compareSet(speciesOf(g), speciesOf(a)),
    text: (h, lang) => speciesOf(h).map((s) => speciesLabel(s)[lang]).join(', '),
  },
  {
    key: 'weapon',
    title: { ru: 'Оружие', en: 'Weapon' },
    verdict: (g, a) => compareExact(weaponKey(g), weaponKey(a)),
    text: (h, lang) => (h.weapon ? h.weapon[lang] || h.weapon.en : lang === 'ru' ? 'Особое' : 'Special'),
  },
  {
    key: 'damage',
    title: { ru: 'Урон', en: 'Damage' },
    verdict: (g, a) => compareDamage(g.damage, a.damage),
    text: (h, lang) => (h.damage ? DAMAGE_LABEL[h.damage][lang] : '?'),
  },
  {
    key: 'abilities',
    title: { ru: 'Умения', en: 'Abilities' },
    verdict: (g, a) => compareSet(g.abilityTags ?? [], a.abilityTags ?? []),
    text: (h, lang) => (h.abilityTags?.length ? h.abilityTags.map((t) => ABILITY_TAG_LABEL[t][lang]).join(' · ') : '?'),
    // Shared tags are bright, the rest dimmed, so a partial (orange) tile says WHICH tags match.
    render: (g, a, lang) =>
      g.abilityTags?.length ? (
        <span className="dd-tags">
          {g.abilityTags.map((tag) => (
            <span key={tag} className={a.abilityTags?.includes(tag) ? 'dd-tag is-hit' : 'dd-tag'}>
              {ABILITY_TAG_LABEL[tag][lang]}
            </span>
          ))}
        </span>
      ) : (
        '?'
      ),
    wide: true,
  },
  {
    key: 'ultimate',
    title: { ru: 'Ульта', en: 'Ultimate' },
    verdict: (g, a) => compareExact(g.ultimateType ?? '?', a.ultimateType ?? '?'),
    text: (h, lang) => (h.ultimateType ? ULTIMATE_LABEL[h.ultimateType][lang] : '?'),
  },
  {
    key: 'clip',
    title: { ru: 'Обойма', en: 'Clip' },
    verdict: (g, a) => compareNumber(g.stats.clipSize, a.stats.clipSize),
    text: (h) => String(h.stats.clipSize ?? '?'),
  },
]

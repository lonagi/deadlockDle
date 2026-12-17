import type { Localized } from './i18n'

export const GENDER_LABEL: Record<string, Localized> = {
  male: { ru: 'Мужчина', en: 'Male' },
  female: { ru: 'Женщина', en: 'Female' },
  other: { ru: 'Другое', en: 'Other' },
}

export const HERO_TYPE_LABEL: Record<string, Localized> = {
  mystic: { ru: 'Мистик', en: 'Mystic' },
  marksman: { ru: 'Стрелок', en: 'Marksman' },
  brawler: { ru: 'Боец', en: 'Brawler' },
  healer: { ru: 'Поддержка', en: 'Support' },
  assassin: { ru: 'Убийца', en: 'Assassin' },
}

export const SPECIES_LABEL: Record<string, Localized> = {
  Human: { ru: 'Человек', en: 'Human' },
  Undead: { ru: 'Нежить', en: 'Undead' },
  Ixian: { ru: 'Иксиец', en: 'Ixian' },
  Vampire: { ru: 'Вампир', en: 'Vampire' },
  God: { ru: 'Бог', en: 'God' },
  Construct: { ru: 'Конструкт', en: 'Construct' },
  Robot: { ru: 'Робот', en: 'Robot' },
  Creature: { ru: 'Существо', en: 'Creature' },
  Animal: { ru: 'Зверь', en: 'Animal' },
  Beast: { ru: 'Зверь', en: 'Beast' },
  Werewolf: { ru: 'Оборотень', en: 'Werewolf' },
  Spirit: { ru: 'Дух', en: 'Spirit' },
  Ghost: { ru: 'Призрак', en: 'Ghost' },
  Gargoyle: { ru: 'Горгулья', en: 'Gargoyle' },
  Golem: { ru: 'Голем', en: 'Golem' },
  Gorgon: { ru: 'Горгона', en: 'Gorgon' },
  Witch: { ru: 'Ведьма', en: 'Witch' },
  Mutant: { ru: 'Мутант', en: 'Mutant' },
  Unknown: { ru: 'Неизвестно', en: 'Unknown' },
}

export const ITEM_CATEGORY_LABEL: Record<string, Localized> = {
  weapon: { ru: 'Оружие', en: 'Weapon' },
  vitality: { ru: 'Живучесть', en: 'Vitality' },
  spirit: { ru: 'Духовность', en: 'Spirit' },
}

const MONTHS: Record<'ru' | 'en', string[]> = {
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}

/** "апр 2024" / "Apr 2024" from YYYY-MM-DD. */
export function formatMonthYear(iso: string | null | undefined, lang: 'ru' | 'en'): string {
  if (!iso) return '?'
  const [y, m] = iso.split('-').map(Number)
  if (!y || !m) return iso
  return `${MONTHS[lang][m - 1]} ${y}`
}

export function speciesLabel(value: string): Localized {
  return SPECIES_LABEL[value] ?? { ru: value, en: value }
}

// Mode metadata (titles, icons) without the mode components, so shared UI (Layout, Home,
// WinPanel, ModeShell) can list modes without importing every mode.
import type { ReactElement } from 'react'
import type { Localized } from '../lib/i18n'
import type { ModeId } from '../lib/pools'
import { IconAbility, IconClassic, IconEmoji, IconItem, IconQuote, IconSplash, IconVoice } from '../components/icons'

export interface ModeMeta {
  id: ModeId
  title: Localized
  subtitle: Localized
  /** What the player guesses: heroes or shop items. */
  kind: 'hero' | 'item'
  Icon: (p: { size?: number }) => ReactElement
}

export const MODES: ModeMeta[] = [
  {
    id: 'classic',
    title: { ru: 'Классика', en: 'Classic' },
    subtitle: { ru: 'Подсказки с каждой попыткой', en: 'Get clues on every try' },
    kind: 'hero',
    Icon: IconClassic,
  },
  {
    id: 'ability',
    title: { ru: 'Умение', en: 'Ability' },
    subtitle: { ru: 'Одно умение — один герой', en: 'One ability, one hero' },
    kind: 'hero',
    Icon: IconAbility,
  },
  {
    id: 'quote',
    title: { ru: 'Цитата', en: 'Quote' },
    subtitle: { ru: 'Угадай, кто это сказал', en: 'Guess who says it' },
    kind: 'hero',
    Icon: IconQuote,
  },
  {
    id: 'voice',
    title: { ru: 'Голос', en: 'Voice' },
    subtitle: { ru: 'Узнай героя по голосу', en: 'Recognize the voice' },
    kind: 'hero',
    Icon: IconVoice,
  },
  {
    id: 'splash',
    title: { ru: 'Арт', en: 'Art' },
    subtitle: { ru: 'Угадай по фрагменту арта', en: 'Guess from a piece of art' },
    kind: 'hero',
    Icon: IconSplash,
  },
  {
    id: 'emoji',
    title: { ru: 'Эмодзи', en: 'Emoji' },
    subtitle: { ru: 'Герой в пяти эмодзи', en: 'A hero in five emoji' },
    kind: 'hero',
    Icon: IconEmoji,
  },
  {
    id: 'item',
    title: { ru: 'Предмет', en: 'Item' },
    subtitle: { ru: 'Угадай предмет из магазина', en: 'Guess the shop item' },
    kind: 'item',
    Icon: IconItem,
  },
]

export const modeById = new Map<ModeId, ModeMeta>(MODES.map((m) => [m.id, m]))

export function nextMode(id: ModeId): ModeMeta | undefined {
  const i = MODES.findIndex((m) => m.id === id)
  return MODES[i + 1]
}

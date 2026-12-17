import { lazy, type ComponentType, type LazyExoticComponent, type ReactElement } from 'react'
import type { Localized } from '../lib/i18n'
import type { ModeId } from '../lib/pools'
import {
  IconAbility,
  IconClassic,
  IconEmoji,
  IconItem,
  IconQuote,
  IconSplash,
  IconVoice,
} from '../components/icons'

export interface ModeProps {
  day: number
}

export interface ModeDef {
  id: ModeId
  title: Localized
  subtitle: Localized
  /** What the player guesses: heroes or shop items. */
  kind: 'hero' | 'item'
  Icon: (p: { size?: number }) => ReactElement
  Component: LazyExoticComponent<ComponentType<ModeProps>>
}

export const MODES: ModeDef[] = [
  {
    id: 'classic',
    title: { ru: 'Классика', en: 'Classic' },
    subtitle: { ru: 'Подсказки с каждой попыткой', en: 'Get clues on every try' },
    kind: 'hero',
    Icon: IconClassic,
    Component: lazy(() => import('./Classic')),
  },
  {
    id: 'ability',
    title: { ru: 'Умение', en: 'Ability' },
    subtitle: { ru: 'Одно умение — один герой', en: 'One ability, one hero' },
    kind: 'hero',
    Icon: IconAbility,
    Component: lazy(() => import('./Ability')),
  },
  {
    id: 'quote',
    title: { ru: 'Цитата', en: 'Quote' },
    subtitle: { ru: 'Угадай, кто это сказал', en: 'Guess who says it' },
    kind: 'hero',
    Icon: IconQuote,
    Component: lazy(() => import('./Quote')),
  },
  {
    id: 'voice',
    title: { ru: 'Голос', en: 'Voice' },
    subtitle: { ru: 'Узнай героя по голосу', en: 'Recognize the voice' },
    kind: 'hero',
    Icon: IconVoice,
    Component: lazy(() => import('./Voice')),
  },
  {
    id: 'splash',
    title: { ru: 'Арт', en: 'Art' },
    subtitle: { ru: 'Угадай по фрагменту арта', en: 'Guess from a piece of art' },
    kind: 'hero',
    Icon: IconSplash,
    Component: lazy(() => import('./Splash')),
  },
  {
    id: 'emoji',
    title: { ru: 'Эмодзи', en: 'Emoji' },
    subtitle: { ru: 'Герой в пяти эмодзи', en: 'A hero in five emoji' },
    kind: 'hero',
    Icon: IconEmoji,
    Component: lazy(() => import('./Emoji')),
  },
  {
    id: 'item',
    title: { ru: 'Предмет', en: 'Item' },
    subtitle: { ru: 'Угадай предмет из магазина', en: 'Guess the shop item' },
    kind: 'item',
    Icon: IconItem,
    Component: lazy(() => import('./Item')),
  },
]

export const modeById = new Map<ModeId, ModeDef>(MODES.map((m) => [m.id, m]))

export function nextMode(id: ModeId): ModeDef | undefined {
  const i = MODES.findIndex((m) => m.id === id)
  return MODES[i + 1]
}

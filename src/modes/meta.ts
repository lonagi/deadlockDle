// Mode metadata (titles, icons) without the mode components, so shared UI (Layout, Home,
// WinPanel, ModeShell) can list modes without importing every mode.
import type { ReactElement } from 'react'
import type { Localized } from '../lib/i18n'
import type { ModeId } from '../lib/pools'
import { IconAbility, IconClassic, IconEmoji, IconItem, IconQuote, IconSplash, IconVoice } from '../components/icons'
import { COPY } from '../seo/content'

/** Mode name and card line come from the shared page copy (also used for SEO and static pages). */
const names = (id: ModeId): Pick<ModeMeta, 'title' | 'subtitle'> => ({
  title: { ru: COPY[id].ru.name, en: COPY[id].en.name },
  subtitle: { ru: COPY[id].ru.card, en: COPY[id].en.card },
})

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
    ...names('classic'),
    kind: 'hero',
    Icon: IconClassic,
  },
  {
    id: 'ability',
    ...names('ability'),
    kind: 'hero',
    Icon: IconAbility,
  },
  {
    id: 'quote',
    ...names('quote'),
    kind: 'hero',
    Icon: IconQuote,
  },
  {
    id: 'voice',
    ...names('voice'),
    kind: 'hero',
    Icon: IconVoice,
  },
  {
    id: 'splash',
    ...names('splash'),
    kind: 'hero',
    Icon: IconSplash,
  },
  {
    id: 'emoji',
    ...names('emoji'),
    kind: 'hero',
    Icon: IconEmoji,
  },
  {
    id: 'item',
    ...names('item'),
    kind: 'item',
    Icon: IconItem,
  },
]

export const modeById = new Map<ModeId, ModeMeta>(MODES.map((m) => [m.id, m]))

export function nextMode(id: ModeId): ModeMeta | undefined {
  const i = MODES.findIndex((m) => m.id === id)
  return MODES[i + 1]
}

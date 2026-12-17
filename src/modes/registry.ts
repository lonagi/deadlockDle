// Mode components. They are imported eagerly (not React.lazy): every mode needs the shared
// dataset anyway and each mode's own code is small, so this costs a few KB but makes switching
// modes instant and removes the "blank page after a new deploy" failure of lazily-loaded chunks.
import type { ComponentType } from 'react'
import type { ModeId } from '../lib/pools'
import Classic from './Classic'
import Ability from './Ability'
import Quote from './Quote'
import Voice from './Voice'
import Splash from './Splash'
import Emoji from './Emoji'
import Item from './Item'

export interface ModeProps {
  day: number
  /** 0 = the daily puzzle; 1, 2, … = extra puzzles of the same day. */
  round: number
}

export const MODE_COMPONENTS: Record<ModeId, ComponentType<ModeProps>> = {
  classic: Classic,
  ability: Ability,
  quote: Quote,
  voice: Voice,
  splash: Splash,
  emoji: Emoji,
  item: Item,
}

export { MODES, modeById, nextMode, type ModeMeta } from './meta'

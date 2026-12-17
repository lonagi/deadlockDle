import '../styles/challenge.css'
import { useId, useState, type ReactNode } from 'react'
import { useI18n, type Localized } from '../lib/i18n'
import { IconLock, IconPlay } from './icons'

/*
 * Optional difficulty challenges, chosen BEFORE the day's puzzle starts.
 *
 * A mode renders <ChallengeGate> instead of its clue until the player presses Start; the clue
 * must not be rendered (or even fetched) before that. On Start the mode saves the choice and
 * `started: true` in the day's `extra` — from then on the challenges are locked for the day and
 * shown read-only with <ChallengeBadges>. Because the choice is made blind, it is a fair
 * "challenge": it goes into the win panel and the share text.
 */

export type ChallengeIcon = 'rotate' | 'blur' | 'grayscale'

export interface Challenge {
  /** Boolean key in the day's saved `extra`. */
  key: string
  icon: ChallengeIcon
  /** Emoji used in the share text. */
  emoji: string
  name: Localized
  /** One short sentence: what the challenge does. */
  description: Localized
  /** Pre-selected in the start card. */
  defaultOn: boolean
}

export type ChallengeValues = Record<string, boolean>

const TEXT = {
  eyebrow: { ru: 'Перед стартом', en: 'Before you start' },
  title: { ru: 'Выбери испытания', en: 'Choose your challenges' },
  sub: {
    ru: 'Испытания усложняют загадку. После старта их нельзя изменить до следующей загадки.',
    en: "Challenges make the puzzle harder. Once you start, they're locked until the next puzzle.",
  },
  start: { ru: 'Начать', en: 'Start' },
  note: {
    ru: 'Выбранные испытания попадут в итог и в текст «Поделиться».',
    en: 'Your challenges are shown with your result and in the share text.',
  },
  label: { ru: 'Испытания', en: 'Challenges' },
  none: { ru: 'без испытаний', en: 'no challenges' },
} satisfies Record<string, Localized>

/** Line-art glyph for a challenge (same stroke style as components/icons). */
function ChallengeGlyph({ icon, size = 20 }: { icon: ChallengeIcon; size?: number }) {
  return (
    <svg
      className="dd-challenge-glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icon === 'rotate' && (
        <>
          <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
          <path d="M19.8 3.8v4.6h-4.6" />
        </>
      )}
      {icon === 'blur' && (
        <>
          <path d="M4 8.5h10.5" />
          <path d="M7 12h13" />
          <path d="M4 15.5h9" />
          <path d="M16.5 15.5H20" />
          <path d="M8.5 19h7" />
        </>
      )}
      {icon === 'grayscale' && (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

interface ChallengeGateProps {
  challenges: readonly Challenge[]
  /** Selection to start from (the saved values, or each challenge's default). */
  initial: ChallengeValues
  /** Called once with the final selection; the mode persists it together with `started: true`. */
  onStart: (chosen: ChallengeValues) => void
}

/** Start card: pick challenges, then press Start. Rendered instead of the clue. */
export function ChallengeGate({ challenges, initial, onStart }: ChallengeGateProps) {
  const { L } = useI18n()
  const [chosen, setChosen] = useState<ChallengeValues>(() =>
    Object.fromEntries(challenges.map((c) => [c.key, initial[c.key] ?? c.defaultOn])),
  )
  const titleId = useId()
  const baseId = useId()

  const toggle = (key: string) => setChosen((cur) => ({ ...cur, [key]: !cur[key] }))

  return (
    <section className="dd-challenge-gate" aria-labelledby={titleId}>
      <header className="dd-challenge-gate__head">
        <p className="dd-eyebrow">{L(TEXT.eyebrow)}</p>
        <h2 className="dd-challenge-gate__title" id={titleId}>
          {L(TEXT.title)}
        </h2>
        <p className="dd-challenge-gate__sub">{L(TEXT.sub)}</p>
      </header>

      <ul className="dd-challenge-gate__list">
        {challenges.map((c) => {
          const on = chosen[c.key] === true
          const nameId = `${baseId}-${c.key}-name`
          const descId = `${baseId}-${c.key}-desc`
          return (
            <li key={c.key}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={nameId}
                aria-describedby={descId}
                className={`dd-challenge-opt${on ? ' is-on' : ''}`}
                onClick={() => toggle(c.key)}
              >
                <span className="dd-challenge-opt__icon" aria-hidden="true">
                  <ChallengeGlyph icon={c.icon} size={22} />
                </span>
                <span className="dd-challenge-opt__text">
                  <span className="dd-challenge-opt__name" id={nameId}>
                    {L(c.name)}
                  </span>
                  <span className="dd-challenge-opt__desc" id={descId}>
                    {L(c.description)}
                  </span>
                </span>
                <span className="dd-challenge-opt__track" aria-hidden="true">
                  <span className="dd-challenge-opt__thumb" />
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <button type="button" className="dd-btn dd-btn--primary dd-btn--lg dd-btn--block dd-challenge-gate__start" onClick={() => onStart(chosen)}>
        <IconPlay size={18} /> {L(TEXT.start)}
      </button>
      <p className="dd-challenge-gate__note">{L(TEXT.note)}</p>
    </section>
  )
}

interface ChallengeBadgesProps {
  challenges: readonly Challenge[]
  values: ChallengeValues
  /** Show a muted "no challenges" badge when none is on (otherwise render nothing). */
  showNone?: boolean
  /** Lock icon before the label: the choice can't be changed any more (during the puzzle). */
  locked?: boolean
  className?: string
  /** Extra line under the badges (e.g. the current blur strength). */
  children?: ReactNode
}

/** Read-only list of the challenges chosen for the day, as gold badges. */
export function ChallengeBadges({ challenges, values, showNone, locked, className, children }: ChallengeBadgesProps) {
  const { L } = useI18n()
  const active = challenges.filter((c) => values[c.key])
  if (!active.length && !showNone) return null
  return (
    <div className={`dd-challenge-badges${className ? ` ${className}` : ''}`}>
      <p className="dd-challenge-badges__row">
        <span className="dd-label dd-challenge-badges__label">
          {locked && <IconLock size={11} />}
          {L(TEXT.label)}:
        </span>
        {active.length ? (
          active.map((c) => (
            <span key={c.key} className="dd-badge dd-badge--gold dd-challenge-badge">
              <ChallengeGlyph icon={c.icon} size={14} />
              {L(c.name)}
            </span>
          ))
        ) : (
          <span className="dd-badge dd-badge--muted">{L(TEXT.none)}</span>
        )}
      </p>
      {children}
    </div>
  )
}

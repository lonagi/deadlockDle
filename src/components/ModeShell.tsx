import { useEffect, useState, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { asset } from '../lib/assets'
import { keys, readJSON, writeJSON } from '../lib/storage'
import { averageGuesses, displayStreak, DISTRIBUTION_BUCKETS, type ModeStats } from '../lib/stats'
import { puzzleNumber } from '../lib/daily'
import type { ModeId } from '../lib/pools'
import { MODES, modeById } from '../modes/meta'
import { latestRound, startNextRound, viewRound } from '../lib/game'
import { href } from '../lib/router'
import { COPY, UI } from '../seo/content'
import { Modal } from './Modal'
import { IconFlame, IconHelp, IconStats } from './icons'

interface ModeShellProps {
  mode: ModeId
  day: number
  /** 0 = daily puzzle, 1+ = extra rounds. */
  round?: number
  stats: ModeStats
  /** Puzzle card content: title + the clue (ability icon, quote, art...). */
  prompt: ReactNode
  /** Content of the "How to play" modal. */
  help: ReactNode
  /** Yesterday's answer (name + icon). */
  yesterday?: { name: string; icon?: string; label: string }
  children: ReactNode
}

export function ModeShell({ mode, day, round = 0, stats, prompt, help, yesterday, children }: ModeShellProps) {
  const { t, L, lang } = useI18n()
  const def = modeById.get(mode)!
  const copy = COPY[mode][lang]
  const [showStats, setShowStats] = useState(false)
  // "How to play" is a quiet, collapsed panel under the puzzle (never a pop-up). The ⓘ button and
  // the small link toggle it; a first-time visitor only gets a soft pulse on the ⓘ button.
  const [showHelp, setShowHelp] = useState(false)
  const [firstVisit] = useState(
    () => !readJSON<boolean>(keys.seenHelp('any'), false) && !MODES.some((m) => readJSON<boolean>(keys.seenHelp(m.id), false)),
  )
  const streak = displayStreak(stats, day)

  // The pulse is a one-time nudge: from the next mode visit on, the ⓘ looks normal.
  useEffect(() => {
    writeJSON(keys.seenHelp('any'), true)
  }, [])

  const [pulse, setPulse] = useState(firstVisit)
  const toggleHelp = () => {
    setShowHelp((v) => !v)
    setPulse(false)
  }

  return (
    <div className="dd-mode">
      <header className="dd-mode-head">
        <div className="dd-mode-head__text">
          <p className="dd-eyebrow">
            {round > 0
              ? `${lang === 'ru' ? 'Дополнительная загадка' : 'Extra puzzle'} ${round + 1} · #${puzzleNumber(day)}`
              : `${lang === 'ru' ? 'Загадка дня' : 'Daily puzzle'} #${puzzleNumber(day)}`}
          </p>
          <h1 className="dd-mode-head__title">{copy.h1}</h1>
          <p className="dd-mode-head__lead">{copy.lead}</p>
        </div>
        <div className="dd-toolbar">
          <span className={`dd-streak${streak > 0 ? ' is-hot' : ''}`} title={`${t('streak')}: ${streak}`}>
            <IconFlame size={18} />
            {streak}
          </span>
          <button type="button" className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm" onClick={() => setShowStats(true)} title={t('stats')} aria-label={t('stats')}>
            <IconStats size={18} />
          </button>
          <button
            type="button"
            className={`dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm${pulse ? ' dd-help-hint' : ''}`}
            onClick={toggleHelp}
            title={t('help')}
            aria-label={t('help')}
            aria-expanded={showHelp}
          >
            <IconHelp size={18} />
          </button>
        </div>
      </header>

      {round > 0 ? (
        <p className="dd-round-note">
          <button type="button" className="dd-round-note__link" onClick={() => viewRound(mode, day, 0)}>
            ← {lang === 'ru' ? 'Загадка дня' : 'Daily puzzle'}
          </button>
          {' · '}
          {lang === 'ru' ? `дополнительная загадка ${round + 1}, на серию не влияет` : `extra puzzle ${round + 1}, doesn't affect the streak`}
        </p>
      ) : (
        latestRound(mode, day) > 0 && (
          <p className="dd-round-note">
            {lang === 'ru' ? 'Загадка дня · ' : 'Daily puzzle · '}
            <button type="button" className="dd-round-note__link" onClick={() => startNextRound(mode, day, 0)}>
              {lang === 'ru' ? 'к дополнительным загадкам' : 'back to extra puzzles'} →
            </button>
          </p>
        )
      )}

      <section className="dd-clue dd-prompt">{prompt}</section>

      {showHelp && (
        <section className="dd-help-inline" aria-label={t('help')}>
          <div className="dd-help-inline__head">
            <span className="dd-label">{t('help')}</span>
            <button type="button" className="dd-help-inline__close" onClick={toggleHelp}>
              {t('hide')}
            </button>
          </div>
          <div className="dd-help">
            {help}
            <p className="dd-help__more">
              {lang === 'ru'
                ? 'Загадка дня одна на всех и меняется в полночь по Москве. После победы можно играть сколько угодно — кнопка «Ещё загадка».'
                : 'The daily puzzle is the same for everyone and changes at midnight Moscow time. After a win, keep playing as long as you like with “Another puzzle”.'}
            </p>
          </div>
        </section>
      )}

      {children}

      {yesterday && (
        <p className="dd-yesterday dd-muted">
          {yesterday.label}:{' '}
          {yesterday.icon && <img src={asset(yesterday.icon)} alt="" className="dd-yesterday__icon" />}
          <b className="dd-accent">{yesterday.name}</b>
        </p>
      )}

      <section className="dd-about">
        <h2 className="dd-about__title">{copy.about.heading}</h2>
        {copy.about.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p className="dd-about__links">
          <span>{UI[lang].otherModes}:</span>
          {MODES.filter((m) => m.id !== mode).map((m) => (
            <a key={m.id} href={href(m.id)}>
              {L(m.title)}
            </a>
          ))}
        </p>
      </section>

      <Modal open={showStats} title={`${t('stats')} — ${L(def.title)}`} onClose={() => setShowStats(false)}>
        <StatsView stats={stats} day={day} />
      </Modal>
    </div>
  )
}

export function StatsView({ stats, day }: { stats: ModeStats; day: number }) {
  const { t } = useI18n()
  const max = Math.max(1, ...stats.distribution)
  const tiles: [string, string | number][] = [
    [t('wins'), stats.wins],
    [t('streak'), displayStreak(stats, day)],
    [t('maxStreak'), stats.maxStreak],
    [t('avgGuesses'), stats.wins ? averageGuesses(stats).toFixed(1) : '—'],
  ]
  return (
    <div className="dd-stats">
      <div className="dd-stats__grid">
        {tiles.map(([label, value]) => (
          <div className="dd-stat" key={label}>
            <div className="dd-stat__label">{label}</div>
            <div className="dd-stat__value">{value}</div>
          </div>
        ))}
      </div>
      <h3 className="dd-section-title dd-stats__h">{t('distribution')}</h3>
      <div className="dd-dist">
        {stats.distribution.map((n, i) => (
          <div className="dd-dist__row" key={i}>
            <span className="dd-dist__k">{i === DISTRIBUTION_BUCKETS - 1 ? `${i + 1}+` : i + 1}</span>
            <span className="dd-dist__track">
              <span className={`dd-dist__bar${n > 0 ? ' has-value' : ''}`} style={{ width: `${Math.max(7, (n / max) * 100)}%` }}>
                {n}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

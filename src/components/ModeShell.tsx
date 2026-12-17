import { useEffect, useState, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { asset } from '../lib/assets'
import { keys, readJSON, writeJSON } from '../lib/storage'
import { averageGuesses, displayStreak, DISTRIBUTION_BUCKETS, type ModeStats } from '../lib/stats'
import { puzzleNumber } from '../lib/daily'
import type { ModeId } from '../lib/pools'
import { MODES, modeById } from '../modes/meta'
import { Modal } from './Modal'
import { IconFlame, IconHelp, IconStats } from './icons'

interface ModeShellProps {
  mode: ModeId
  day: number
  stats: ModeStats
  /** Puzzle card content: title + the clue (ability icon, quote, art...). */
  prompt: ReactNode
  /** Content of the "How to play" modal. */
  help: ReactNode
  /** Yesterday's answer (name + icon). */
  yesterday?: { name: string; icon?: string; label: string }
  children: ReactNode
}

export function ModeShell({ mode, day, stats, prompt, help, yesterday, children }: ModeShellProps) {
  const { t, L } = useI18n()
  const def = modeById.get(mode)!
  const [showStats, setShowStats] = useState(false)
  // Open "How to play" automatically only on the player's very first mode visit (once per site,
  // not once per mode): a full-screen dialog on every first visit felt like the page vanished.
  const [showHelp, setShowHelp] = useState(
    () => !readJSON<boolean>(keys.seenHelp('any'), false) && !MODES.some((m) => readJSON<boolean>(keys.seenHelp(m.id), false)),
  )
  const streak = displayStreak(stats, day)

  useEffect(() => {
    writeJSON(keys.seenHelp('any'), true)
  }, [])

  return (
    <div className="dd-mode">
      <div className="dd-toolbar">
        <button type="button" className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm" onClick={() => setShowStats(true)} title={t('stats')} aria-label={t('stats')}>
          <IconStats size={20} />
        </button>
        <span className={`dd-streak${streak > 0 ? ' is-hot' : ''}`} title={`${t('streak')}: ${streak}`}>
          <IconFlame size={20} />
          {streak}
        </span>
        <span className="dd-label dd-toolbar__puzzle">
          {L(def.title)} · #{puzzleNumber(day)}
        </span>
        <button type="button" className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm" onClick={() => setShowHelp(true)} title={t('help')} aria-label={t('help')}>
          <IconHelp size={20} />
        </button>
      </div>

      <section className="dd-clue dd-prompt">{prompt}</section>

      {children}

      {yesterday && (
        <p className="dd-yesterday dd-muted">
          {yesterday.label}:{' '}
          {yesterday.icon && <img src={asset(yesterday.icon)} alt="" className="dd-yesterday__icon" />}
          <b className="dd-accent">{yesterday.name}</b>
        </p>
      )}

      <Modal open={showHelp} title={`${t('help')} — ${L(def.title)}`} onClose={() => setShowHelp(false)} wide>
        <div className="dd-help">{help}</div>
      </Modal>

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

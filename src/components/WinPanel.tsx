import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { asset, heroRgb } from '../lib/assets'
import { triesLabel, useI18n } from '../lib/i18n'
import { buildShareText, copyText } from '../lib/share'
import { navigate } from '../lib/router'
import { puzzleNumber } from '../lib/daily'
import { isSolved, startNextRound } from '../lib/game'
import { MODES, modeById } from '../modes/meta'
import type { ModeId } from '../lib/pools'
import { Countdown } from './Countdown'
import { IconArrowRight, IconCheck, IconRefresh, IconShare } from './icons'

interface WinPanelProps {
  mode: ModeId
  day: number
  /** 0 = daily puzzle, 1+ = extra rounds. */
  round?: number
  tries: number
  answerName: string
  /** Portrait / item art shown big in the panel. */
  portrait?: string
  /** Decorative background art (hero background panel). */
  background?: string
  /** Hero/item tint "#RRGGBB". */
  color?: string
  answerCaption?: string
  /** Emoji rows for the share text (e.g. classic tiles). */
  shareRows?: string[]
  shareExtra?: string
  /** Bonus round or extra reveal (audio, full art...). */
  children?: ReactNode
  /** Extra class on the panel for mode-specific styling. */
  className?: string
}

export function WinPanel({ mode, day, round = 0, tries, answerName, portrait, background, color, answerCaption, shareRows, shareExtra, children, className }: WinPanelProps) {
  const { t, L, lang } = useI18n()
  const [toast, setToast] = useState<null | boolean>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const def = modeById.get(mode)!
  // Next unsolved mode after this one (wrapping), if any.
  const idx = MODES.findIndex((m) => m.id === mode)
  const ordered = [...MODES.slice(idx + 1), ...MODES.slice(0, idx)]
  const next = ordered.find((m) => !isSolved(m.id, day))

  const share = async () => {
    const text = buildShareText({
      modeTitle: round > 0 ? `${L(def.title)} · ${lang === 'ru' ? 'загадка' : 'puzzle'} ${round + 1}` : L(def.title),
      puzzleNumber: puzzleNumber(day),
      tries: triesLabel(tries, lang),
      rows: shareRows,
      extra: shareExtra,
      route: mode,
      lang,
    })
    setToast(await copyText(text))
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2800)
  }

  const style = color ? ({ '--hero': heroRgb(color) } as CSSProperties) : undefined

  return (
    <section className={`dd-win dd-winpanel${className ? ` ${className}` : ''}`} style={style} aria-live="polite">
      {background && <img className="dd-win__bg" src={asset(background)} alt="" aria-hidden="true" />}
      <p className="dd-eyebrow">{t('winTitle')}</p>
      {portrait && <img className="dd-win__portrait" src={asset(portrait)} alt={answerName} />}
      <p className="dd-winpanel__you">{t('youGuessed')}</p>
      <h2 className="dd-hero-name">{answerName}</h2>
      {answerCaption && <p className="dd-winpanel__caption">{answerCaption}</p>}
      <p className="dd-winpanel__tries">
        <span className="dd-badge dd-badge--gold">{triesLabel(tries, lang)}</span>
      </p>
      {children && <div className="dd-winpanel__extra">{children}</div>}
      <div className="dd-winpanel__actions">
        <button type="button" className="dd-btn dd-btn--primary" onClick={() => startNextRound(mode, day, round)}>
          <IconRefresh size={18} /> {lang === 'ru' ? 'Ещё загадка' : 'Another puzzle'}
        </button>
        <button type="button" className="dd-btn dd-btn--outline" onClick={share}>
          <IconShare size={18} /> {t('share')}
        </button>
        {next ? (
          <button type="button" className="dd-btn dd-btn--ghost" onClick={() => navigate(next.id)}>
            {t('nextMode')}: {L(next.title)} <IconArrowRight size={18} />
          </button>
        ) : (
          <span className="dd-badge dd-badge--correct dd-badge--pill">
            <IconCheck size={14} /> {t('allDone')}
          </span>
        )}
      </div>
      <Countdown />
      {toast !== null &&
        // Portal: the win panel keeps a transform from its entrance animation, which would make it
        // the containing block of this position:fixed toast (and clip it).
        createPortal(
        <div className="dd-toaster" role="status" aria-live="polite">
          <div className={`dd-toast ${toast ? 'dd-toast--success' : 'dd-toast--error'}`}>
            <div>
              <p className="dd-toast__title">{toast ? t('copied') : t('copyFailed')}</p>
            </div>
            <span className="dd-toast__progress" />
          </div>
        </div>,
        document.body,
      )}
    </section>
  )
}

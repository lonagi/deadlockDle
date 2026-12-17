import type { CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import { href } from '../lib/router'
import { isSolved, useProgressVersion } from '../lib/game'
import { puzzleNumber } from '../lib/daily'
import { Countdown } from '../components/Countdown'
import { MODES } from './meta'

export default function Home({ day }: { day: number }) {
  const { t, L, lang } = useI18n()
  useProgressVersion() // re-render the solved marks after a win
  const solvedCount = MODES.filter((m) => isSolved(m.id, day)).length
  return (
    <div className="dd-home">
      <section className="dd-home__hero">
        <span className="dd-sigil dd-home__sigil" aria-hidden="true" />
        <p className="dd-eyebrow">{lang === 'ru' ? 'Ежедневный квиз по Deadlock' : 'Daily Deadlock quiz'}</p>
        <h1 className="dd-wordmark dd-wordmark--lg dd-home__title">
          <span className="dd-wordmark__sigil" aria-hidden="true" />
          <span className="dd-wordmark__text">
            deadlock<em>Dle</em>
          </span>
        </h1>
        <p className="dd-lead dd-home__lead">
          {lang === 'ru'
            ? 'Угадай героя по свойствам, умению, цитате, голосу, арту и эмодзи, а ещё предмет из магазина. Каждый день в полночь по Москве — новые загадки.'
            : 'Guess the hero from clues, an ability, a quote, a voice line, art and emoji — plus a shop item. New puzzles every day at midnight Moscow time.'}
        </p>
      </section>

      <div className="dd-home__progress">
        <span className="dd-label">
          {t('puzzle')} #{puzzleNumber(day)} · {t('solvedToday')}: {solvedCount}/{MODES.length}
        </span>
        <div className="dd-progress">
          <div className="dd-progress__bar" style={{ '--dd-progress': solvedCount / MODES.length } as CSSProperties} />
        </div>
      </div>

      <nav className="dd-nav-mode dd-home__modes" aria-label={lang === 'ru' ? 'Режимы' : 'Modes'}>
        {MODES.map((m) => (
          <a key={m.id} className={`dd-nav-mode__item${isSolved(m.id, day) ? ' is-done' : ''}`} href={href(m.id)}>
            <span className="dd-nav-mode__icon">
              <m.Icon size={24} />
            </span>
            <span className="dd-nav-mode__title">{L(m.title)}</span>
            <span className="dd-nav-mode__desc">{L(m.subtitle)}</span>
          </a>
        ))}
      </nav>

      <div className="dd-divider">
        <span className="dd-divider__gem" />
      </div>
      <Countdown />
    </div>
  )
}

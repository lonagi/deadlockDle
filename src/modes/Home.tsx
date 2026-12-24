import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Hero } from '../data/types'
import { heroBySlug } from '../data'
import { triesLabel, useI18n, type Lang } from '../lib/i18n'
import { href } from '../lib/router'
import { isSolved, useProgressVersion } from '../lib/game'
import { dateForIndex, formatCountdown, msUntilReset, puzzleNumber } from '../lib/daily'
import { displayStreak, getStats } from '../lib/stats'
import { answerId } from '../lib/schedule'
import { asset, heroRgb, REPO_URL } from '../lib/assets'
import { IconArrowRight, IconCheck, IconPlay } from '../components/icons'
import { CLASSIC_COLUMNS } from './classicColumns'
import { MODES } from './meta'
import { COPY, FAQ } from '../seo/content'

export default function Home({ day }: { day: number }) {
  const { L, lang } = useI18n()
  useProgressVersion() // re-render the solved marks after a win
  const ru = lang === 'ru'
  const solvedCount = MODES.filter((m) => isSolved(m.id, day)).length
  const next = MODES.find((m) => !isSolved(m.id, day))
  const bestStreak = Math.max(0, ...MODES.map((m) => displayStreak(getStats(m.id), day)))
  const date = new Date(`${dateForIndex(day)}T12:00:00Z`).toLocaleDateString(ru ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const toModes = () => document.getElementById('modes')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="dd-home">
      <section className="dd-container dd-hero">
        <div className="dd-hero__copy">
          <span className="dd-pill">
            <span className="dd-pill__tag">#{puzzleNumber(day)}</span>
            {ru ? `Загадки на ${date}` : `Puzzles for ${date}`}
          </span>
          <h1 className="dd-hero__title">
            {COPY.home[lang].h1} <span className="dd-accent">{COPY.home[lang].h1Accent}</span>
          </h1>
          <p className="dd-hero__lead">{COPY.home[lang].lead}</p>
          <div className="dd-hero__ctas">
            {next ? (
              <a className="dd-btn dd-btn--primary dd-btn--cta" href={href(next.id)}>
                <IconPlay size={16} />
                {solvedCount === 0 ? (ru ? 'Начать с Классики' : 'Start with Classic') : `${ru ? 'Продолжить' : 'Continue'}: ${L(next.title)}`}
              </a>
            ) : (
              <a className="dd-btn dd-btn--primary dd-btn--cta" href={href('classic')}>
                <IconCheck size={16} />
                {ru ? 'Всё решено — ещё загадки' : 'All solved — more puzzles'}
              </a>
            )}
            <button type="button" className="dd-link-arrow" onClick={toModes}>
              {ru ? 'Все режимы' : 'All modes'}
              <IconArrowRight size={16} />
            </button>
          </div>
          <p className="dd-hero__meta">
            {ru
              ? 'Бесплатно · без регистрации · 7 режимов · новые загадки в 00:00 по Москве'
              : 'Free · no sign-up · 7 modes · new puzzles at 00:00 Moscow time'}
          </p>
        </div>
        <SamplePreview day={day} lang={lang} />
      </section>

      <section className="dd-container dd-statband" aria-label={ru ? 'Сегодня' : 'Today'}>
        <dl className="dd-statband__grid">
          <div className="dd-stat">
            <dt className="dd-stat__label">{ru ? 'Загадка' : 'Puzzle'}</dt>
            <dd className="dd-stat__value">#{puzzleNumber(day)}</dd>
            <dd className="dd-stat__hint">{date}</dd>
          </div>
          <div className="dd-stat">
            <dt className="dd-stat__label">{ru ? 'Решено сегодня' : 'Solved today'}</dt>
            <dd className="dd-stat__value">
              {solvedCount}
              <span className="dd-stat__of">/{MODES.length}</span>
            </dd>
            <dd className="dd-stat__hint">{ru ? 'режимов дня' : 'daily modes'}</dd>
          </div>
          <div className="dd-stat">
            <dt className="dd-stat__label">{ru ? 'Лучшая серия' : 'Best streak'}</dt>
            <dd className="dd-stat__value">{bestStreak}</dd>
            <dd className="dd-stat__hint">{ru ? 'дней подряд в одном режиме' : 'days in a row in one mode'}</dd>
          </div>
          <div className="dd-stat">
            <dt className="dd-stat__label">{ru ? 'Новые загадки через' : 'New puzzles in'}</dt>
            <dd className="dd-stat__value">
              <Countdown />
            </dd>
            <dd className="dd-stat__hint">{ru ? 'в 00:00 по Москве (UTC+3)' : 'at 00:00 Moscow time (UTC+3)'}</dd>
          </div>
        </dl>
      </section>

      <section className="dd-container dd-section" id="modes">
        <p className="dd-eyebrow">{ru ? 'Режимы' : 'Modes'}</p>
        <h2 className="dd-section__title">{ru ? 'Семь способов угадать' : 'Seven ways to guess'}</h2>
        <p className="dd-section__lead">
          {ru
            ? 'В каждом режиме своя загадка дня. Решил — откроется «Ещё загадка», и можно продолжать сколько угодно.'
            : 'Every mode has its own daily puzzle. Solve it and “Another puzzle” unlocks, so you can keep going.'}
        </p>
        <nav className="dd-nav-mode" aria-label={ru ? 'Режимы' : 'Modes'}>
          {MODES.map((m) => (
            <a key={m.id} className={`dd-nav-mode__item${isSolved(m.id, day) ? ' is-done' : ''}`} href={href(m.id)}>
              <span className="dd-nav-mode__icon">
                <m.Icon size={20} />
              </span>
              <span className="dd-nav-mode__title">{L(m.title)}</span>
              <span className="dd-nav-mode__desc">{L(m.subtitle)}</span>
            </a>
          ))}
        </nav>
      </section>

      <section className="dd-container dd-section dd-faq">
        <div className="dd-faq__intro">
          <p className="dd-eyebrow">{ru ? 'Нужна помощь?' : 'Need help?'}</p>
          <h2 className="dd-section__title">{ru ? 'Частые вопросы' : 'FAQ'}</h2>
          <p className="dd-muted">
            {ru ? 'Не нашёл ответ? Напиши в ' : "Didn't find an answer? Open an "}
            <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">
              {ru ? 'issues на GitHub' : 'issue on GitHub'}
            </a>
            .
          </p>
        </div>
        <div className="dd-faq__list">
          {FAQ[lang].map(({ q, a }, i) => (
            <details className="dd-accordion" key={q} open={i === 0}>
              <summary>{q}</summary>
              <div className="dd-accordion__body">{a}</div>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}

function Countdown() {
  const [ms, setMs] = useState(() => msUntilReset())
  useEffect(() => {
    const id = window.setInterval(() => setMs(msUntilReset()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return <span className="dd-stat__clock">{formatCountdown(ms)}</span>
}

/* ---------- sample Classic game (the "app preview" window of the hero) ---------- */

/** Possible sample answers; the first that is not today's or tomorrow's Classic answer is used. */
const SAMPLE_ANSWERS = ['haze', 'infernus', 'seven', 'vindicta', 'abrams']
const SAMPLE_GUESSES = ['lady-geist', 'dynamo', 'mo-and-krill', 'wraith', 'kelvin', 'pocket']

function SamplePreview({ day, lang }: { day: number; lang: Lang }) {
  const ru = lang === 'ru'
  const { answer, rows } = useMemo(() => {
    const avoid = new Set([answerId('classic', day), answerId('classic', day + 1)])
    const answer = SAMPLE_ANSWERS.map((s) => heroBySlug.get(s)).find((h): h is Hero => !!h && !avoid.has(h.id))
    const guesses = SAMPLE_GUESSES.map((s) => heroBySlug.get(s))
      .filter((h): h is Hero => !!h && h.id !== answer?.id && !avoid.has(h.id))
      .slice(0, 3)
    return { answer, rows: answer ? [answer, ...guesses.reverse()] : [] }
  }, [day])
  if (!answer) return null
  return (
    <div className="dd-hero__preview" aria-hidden="true">
      <div className="dd-window">
        <div className="dd-window__bar">
          <span className="dd-window__chip">{ru ? 'Классика' : 'Classic'}</span>
          <span className="dd-window__title">{ru ? 'Пример партии' : 'Sample game'}</span>
          <span className="dd-window__dots">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="dd-window__body">
          <div className="dd-sample">
            <div className="dd-sample__head">
              <span>{ru ? 'Герой' : 'Hero'}</span>
              {CLASSIC_COLUMNS.map((c) => (
                <span key={c.key}>{c.title[lang]}</span>
              ))}
            </div>
            {rows.map((g) => (
              <div className="dd-sample__row" key={g.id}>
                <span className="dd-sample__hero" style={{ '--hero': heroRgb(g.color) } as CSSProperties}>
                  <img src={asset(g.images.icon)} alt="" loading="lazy" />
                </span>
                {CLASSIC_COLUMNS.map((c) => {
                  const v = c.verdict(g, answer)
                  return (
                    <span key={c.key} className={`dd-sample__tile is-${v.mark}${v.arrow ? ` is-${v.arrow}` : ''}`}>
                      {c.text(g, lang)}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="dd-hero__toast">
        <span className="dd-hero__toast-icon">
          <IconCheck size={14} />
        </span>
        <span>
          <b>{ru ? `Угадано за ${triesLabel(rows.length, lang)}` : `Solved in ${triesLabel(rows.length, lang)}`}</b>
          <span className="dd-hero__toast-sub">
            {ru ? 'Ответ' : 'Answer'}: {answer.name[lang]}
          </span>
        </span>
      </div>
    </div>
  )
}

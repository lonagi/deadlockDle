import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n, type Lang } from '../lib/i18n'
import { browserLang, href, NOT_FOUND, rememberLang, storedLang } from '../lib/router'
import { keys, readJSON, writeJSON } from '../lib/storage'
import { REPO_URL } from '../lib/assets'
import { isSolved, useProgressVersion } from '../lib/game'
import { MODES } from '../modes/meta'
import { Modal } from './Modal'
import { IconGear, IconPlay } from './icons'

interface LayoutProps {
  route: string
  day: number
  children: ReactNode
}

export function Layout({ route, day, children }: LayoutProps) {
  const { t, L, lang, setLang } = useI18n()
  const [settings, setSettings] = useState(false)
  useProgressVersion() // re-render the solved marks after a win
  const ru = lang === 'ru'
  // The cream header button: the next mode still unsolved today (after the current one).
  const here = MODES.findIndex((m) => m.id === route)
  const ordered = here >= 0 ? [...MODES.slice(here + 1), ...MODES.slice(0, here + 1)] : MODES
  const next = ordered.find((m) => !isSolved(m.id, day) && m.id !== route)

  // Someone who chose (or whose browser speaks) the other language gets a quiet one-line offer,
  // never an automatic redirect: every language lives at its own URL.
  const [hintGone, setHintGone] = useState(() => readJSON<{ langHint?: boolean }>(keys.settings(), {}).langHint === false)
  const other: Lang = lang === 'ru' ? 'en' : 'ru'
  const showLangHint = !hintGone && route !== NOT_FOUND && (storedLang() ?? browserLang()) === other
  const dismissHint = () => {
    writeJSON(keys.settings(), { ...readJSON<object>(keys.settings(), {}), langHint: false })
    setHintGone(true)
  }

  const resetAll = () => {
    if (!window.confirm(t('resetConfirm'))) return
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ddle:'))
      .forEach((k) => localStorage.removeItem(k))
    window.location.reload()
  }

  return (
    <>
      {showLangHint && (
        <div className="dd-langhint" lang={other} data-nosnippet="">
          <span>{other === 'en' ? 'This page is also available in English.' : 'Эта страница есть на русском.'}</span>
          <button type="button" className="dd-langhint__go" onClick={() => setLang(other)}>
            {other === 'en' ? 'Switch to English' : 'Перейти на русский'}
          </button>
          <button type="button" className="dd-langhint__close" onClick={dismissHint} aria-label={other === 'en' ? 'Dismiss' : 'Закрыть'}>
            ×
          </button>
        </div>
      )}
      <header className="dd-header">
        <div className="dd-header__inner">
          <a className="dd-wordmark" href={href('')} aria-label={ru ? 'deadlockDle — на главную' : 'deadlockDle — home'}>
            <span className="dd-wordmark__sigil" aria-hidden="true" />
            <span className="dd-wordmark__text">
              deadlock<em>Dle</em>
            </span>
          </a>
          <nav className="dd-header__nav" aria-label={ru ? 'Режимы' : 'Modes'}>
            {MODES.map((m) => {
              const solved = isSolved(m.id, day)
              return (
                <a key={m.id} className="dd-nav-link" href={href(m.id)} aria-current={route === m.id ? 'page' : undefined}>
                  {L(m.title)}
                  {solved && <span className="dd-nav-link__done" role="img" aria-label={ru ? 'решено' : 'solved'} />}
                </a>
              )
            })}
          </nav>
          <div className="dd-header__actions">
            <LangMenu lang={lang} setLang={setLang} />
            <button
              type="button"
              className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm"
              onClick={() => setSettings(true)}
              aria-label={t('settings')}
              title={t('settings')}
            >
              <IconGear size={18} />
            </button>
            {next && (
              <a className="dd-btn dd-btn--primary dd-btn--sm dd-header__cta" href={href(next.id)}>
                <IconPlay size={15} />
                {ru ? 'Играть' : 'Play'}
                <span className="dd-header__cta-mode">· {L(next.title)}</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="dd-main">
        <div className="dd-page-art" aria-hidden="true" />
        {children}
      </main>

      <footer className="dd-footer">
        <div className="dd-container dd-footer__inner">
          <div className="dd-footer__about">
            <a className="dd-wordmark" href={href('')}>
              <span className="dd-wordmark__sigil" aria-hidden="true" />
              <span className="dd-wordmark__text">
                deadlock<em>Dle</em>
              </span>
            </a>
            <p>
              {ru
                ? 'Ежедневные загадки по Deadlock: угадай героя по свойствам, умению, цитате, голосу, арту и эмодзи, а ещё предмет из магазина.'
                : 'Daily Deadlock puzzles: guess the hero from clues, an ability, a quote, a voice line, art and emoji — plus a shop item.'}
            </p>
            <p>{t('disclaimer')}</p>
          </div>
          <div className="dd-footer__cols">
            <div className="dd-footer__col">
              <h3>{ru ? 'Режимы' : 'Modes'}</h3>
              <ul>
                {MODES.map((m) => (
                  <li key={m.id}>
                    <a href={href(m.id)}>{L(m.title)}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="dd-footer__col">
              <h3>{ru ? 'Проект' : 'Project'}</h3>
              <ul>
                <li>
                  <a href={REPO_URL} target="_blank" rel="noreferrer">
                    {t('sourceCode')}
                  </a>
                </li>
                <li>
                  <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">
                    {ru ? 'Сообщить об ошибке' : 'Report a bug'}
                  </a>
                </li>
                <li>
                  {/* onClick: also remembers the choice when the link is opened in a new tab */}
                  <a href={href(route, other)} hrefLang={other} lang={other} onClick={() => rememberLang(other)}>
                    {LANG_NAMES[other]}
                  </a>
                </li>
                <li>
                  <button type="button" className="dd-footer__link" onClick={() => setSettings(true)}>
                    {t('settings')}
                  </button>
                </li>
              </ul>
            </div>
            <div className="dd-footer__col">
              <h3>{ru ? 'Данные' : 'Data'}</h3>
              <ul>
                <li>
                  <a href="https://deadlock-api.com" target="_blank" rel="noreferrer">
                    Deadlock API
                  </a>
                </li>
                <li>
                  <a href="https://deadlock.wiki" target="_blank" rel="noreferrer">
                    Deadlock Wiki
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="dd-container dd-footer__bottom">
          <span>© 2026 deadlockDle</span>
          <span aria-hidden="true">·</span>
          <span>{ru ? 'Новые загадки каждый день в 00:00 по Москве' : 'New puzzles every day at 00:00 Moscow time'}</span>
        </div>
      </footer>

      <Modal open={settings} title={t('settings')} onClose={() => setSettings(false)}>
        <div className="dd-settings">
          <div className="dd-settings__row">
            <span>{t('language')}</span>
            <LangSwitch lang={lang} setLang={setLang} />
          </div>
          <div className="dd-settings__row">
            <span className="dd-muted">{t('resetConfirm')}</span>
            <button type="button" className="dd-btn dd-btn--danger dd-btn--sm" onClick={resetAll}>
              {t('resetProgress')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}

const LANG_NAMES: Record<Lang, string> = { ru: 'Русский', en: 'English' }

/** Header language picker: "RU ▾" opens a two-item menu (closes on pick, outside click, Esc). */
function LangMenu({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="dd-lang" ref={ref}>
      <button
        type="button"
        className="dd-lang__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${lang === 'ru' ? 'Язык' : 'Language'}: ${LANG_NAMES[lang]}`}
        onClick={() => setOpen((v) => !v)}
      >
        {lang.toUpperCase()}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="dd-lang__menu" role="menu">
          {(['ru', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="menuitemradio"
              aria-checked={lang === l}
              onClick={() => {
                setLang(l)
                setOpen(false)
              }}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="dd-lang-toggle" role="group" aria-label="language">
      {(['ru', 'en'] as const).map((l) => (
        <button key={l} type="button" className={lang === l ? 'is-active' : undefined} onClick={() => setLang(l)} aria-pressed={lang === l}>
          {LANG_NAMES[l]}
        </button>
      ))}
    </div>
  )
}

import { useState, type ReactNode } from 'react'
import { useI18n, type Lang } from '../lib/i18n'
import { href } from '../lib/router'
import { REPO_URL } from '../lib/assets'
import { isSolved, useProgressVersion } from '../lib/game'
import { MODES } from '../modes/registry'
import { Modal } from './Modal'
import { IconGear, IconHome } from './icons'

interface LayoutProps {
  route: string
  day: number
  children: ReactNode
}

export function Layout({ route, day, children }: LayoutProps) {
  const { t, L, lang, setLang } = useI18n()
  const [settings, setSettings] = useState(false)
  useProgressVersion() // re-render the solved marks after a win
  const onModePage = MODES.some((m) => m.id === route)

  const resetAll = () => {
    if (!window.confirm(t('resetConfirm'))) return
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ddle:'))
      .forEach((k) => localStorage.removeItem(k))
    window.location.reload()
  }

  return (
    <>
      <header className="dd-header">
        <div className="dd-header__inner">
          <a className="dd-wordmark" href={href('')} aria-label="deadlockDle">
            <span className="dd-wordmark__sigil" aria-hidden="true" />
            <span className="dd-wordmark__text">
              deadlock<em>Dle</em>
            </span>
          </a>
          <div className="dd-header__actions">
            <LangSwitch lang={lang} setLang={setLang} />
            <button
              type="button"
              className="dd-btn dd-btn--ghost dd-btn--icon"
              onClick={() => setSettings(true)}
              aria-label={t('settings')}
              title={t('settings')}
            >
              <IconGear size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className="dd-main">
        <div className="dd-container dd-container--narrow">
          {onModePage && (
            <nav className="dd-nav-mode dd-nav-mode--compact dd-modebar" aria-label={lang === 'ru' ? 'Режимы' : 'Modes'}>
              <a className="dd-nav-mode__item dd-modebar__home" href={href('')} title={t('backHome')} aria-label={t('backHome')}>
                <span className="dd-nav-mode__icon">
                  <IconHome size={20} />
                </span>
              </a>
              {MODES.map((m) => {
                const active = route === m.id
                const solved = isSolved(m.id, day)
                return (
                  <a
                    key={m.id}
                    className={`dd-nav-mode__item${active ? ' is-active' : ''}${solved ? ' is-done' : ''}`}
                    href={href(m.id)}
                    title={L(m.title)}
                    aria-label={L(m.title)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="dd-nav-mode__icon">
                      <m.Icon size={22} />
                    </span>
                  </a>
                )
              })}
            </nav>
          )}
          {children}
        </div>
      </main>

      <footer className="dd-footer">
        <div className="dd-container dd-container--narrow dd-footer__inner">
          <p>
            <span className="dd-footer__brand">deadlockDle</span> · {t('dataCredit')} ·{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              {t('sourceCode')}
            </a>
          </p>
          <p className="dd-footer__legal">{t('disclaimer')}</p>
        </div>
      </footer>

      <Modal open={settings} title={t('settings')} onClose={() => setSettings(false)}>
        <div className="dd-settings">
          <div className="dd-settings__row">
            <span>{t('language')}</span>
            <LangSwitch lang={lang} setLang={setLang} full />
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

function LangSwitch({ lang, setLang, full }: { lang: Lang; setLang: (l: Lang) => void; full?: boolean }) {
  return (
    <div className="dd-lang-toggle" role="group" aria-label="language">
      {(['ru', 'en'] as const).map((l) => (
        <button key={l} type="button" className={lang === l ? 'is-active' : undefined} onClick={() => setLang(l)} aria-pressed={lang === l}>
          {full ? (l === 'ru' ? 'Русский' : 'English') : l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

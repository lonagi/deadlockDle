import { Component, type ErrorInfo, type ReactNode } from 'react'
import { href } from '../lib/router'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Catches render errors so a crash shows a recovery card instead of a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('deadlockDle crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    const ru = document.documentElement.lang !== 'en'
    return (
      <section className="dd-clue dd-crash" role="alert">
        <h2 className="dd-h3">{ru ? 'Что-то пошло не так' : 'Something went wrong'}</h2>
        <p className="dd-muted">
          {ru
            ? 'Эта часть страницы не смогла загрузиться. Попробуйте обновить страницу — прогресс сохранится.'
            : 'This part of the page failed to load. Try reloading — your progress is kept.'}
        </p>
        <div className="dd-crash__actions">
          <button type="button" className="dd-btn dd-btn--primary" onClick={() => window.location.reload()}>
            {ru ? 'Обновить' : 'Reload'}
          </button>
          {/* A full page load, not in-app navigation: it also recovers a crash of the layout itself. */}
          <a
            className="dd-btn dd-btn--outline"
            href={href('')}
            onClick={(e) => {
              e.preventDefault()
              window.location.assign(href(''))
            }}
          >
            {ru ? 'На главную' : 'Home'}
          </a>
        </div>
      </section>
    )
  }
}

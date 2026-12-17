import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * Catches render/lazy-load errors so a failed chunk (e.g. an old tab after a new deploy)
 * shows a reload prompt instead of a blank page.
 */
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
        <h2 className="dd-h3">{ru ? 'Сайт обновился' : 'The site was updated'}</h2>
        <p className="dd-muted">
          {ru
            ? 'Не удалось загрузить часть страницы — скорее всего, вышла новая версия. Обновите страницу, прогресс сохранится.'
            : "Part of the page failed to load — most likely a new version was released. Reload the page; your progress is kept."}
        </p>
        <button type="button" className="dd-btn dd-btn--primary" onClick={() => window.location.reload()}>
          {ru ? 'Обновить' : 'Reload'}
        </button>
      </section>
    )
  }
}

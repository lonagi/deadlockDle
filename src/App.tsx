import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { NOT_FOUND, useRouteState } from './lib/router'
import { useRound, useToday } from './lib/game'
import { MODE_COMPONENTS } from './modes/registry'
import { modeById } from './modes/meta'
import type { ModeId } from './lib/pools'
import { applyHead } from './seo/head'
import Home from './modes/Home'
import NotFound from './modes/NotFound'

export default function App() {
  const { route, lang } = useRouteState()
  const day = useToday()
  const mode = modeById.get(route as ModeId)
  const Mode = mode ? MODE_COMPONENTS[mode.id] : null
  const round = useRound(mode?.id, day)

  // Title, description, canonical, hreflang and Open Graph tags follow in-app navigation.
  useEffect(() => {
    applyHead(route === NOT_FOUND ? null : mode ? mode.id : 'home', lang)
  }, [route, mode, lang])

  return (
    <Layout route={route} day={day}>
      {/* key: a new boundary per route, so navigating away from a crashed view recovers */}
      <ErrorBoundary key={route}>
        {/* key: remount on a new day or round so every puzzle starts from fresh state */}
        {Mode ? (
          <div className="dd-container dd-container--narrow">
            <Mode key={`${route}:${day}:${round}`} day={day} round={round} />
          </div>
        ) : route === NOT_FOUND ? (
          <NotFound />
        ) : (
          <Home day={day} />
        )}
      </ErrorBoundary>
    </Layout>
  )
}

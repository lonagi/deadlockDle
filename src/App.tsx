import { Suspense } from 'react'
import { Layout } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useRoute } from './lib/router'
import { useToday } from './lib/game'
import { modeById } from './modes/registry'
import type { ModeId } from './lib/pools'
import Home from './modes/Home'

export default function App() {
  const route = useRoute()
  const day = useToday()
  const mode = modeById.get(route as ModeId)

  return (
    <Layout route={route} day={day}>
      {/* key: a new boundary per route, so navigating away from a crashed view recovers */}
      <ErrorBoundary key={route}>
        {mode ? (
          <Suspense fallback={<div className="dd-loading" aria-busy="true" />}>
            {/* key: remount on day change so every mode starts from fresh state at midnight */}
            <mode.Component key={`${mode.id}:${day}`} day={day} />
          </Suspense>
        ) : (
          <Home day={day} />
        )}
      </ErrorBoundary>
    </Layout>
  )
}

import { Layout } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useRoute } from './lib/router'
import { useToday } from './lib/game'
import { MODE_COMPONENTS } from './modes/registry'
import { modeById } from './modes/meta'
import type { ModeId } from './lib/pools'
import Home from './modes/Home'

export default function App() {
  const route = useRoute()
  const day = useToday()
  const mode = modeById.get(route as ModeId)
  const Mode = mode ? MODE_COMPONENTS[mode.id] : null

  return (
    <Layout route={route} day={day}>
      {/* key: a new boundary per route, so navigating away from a crashed view recovers */}
      <ErrorBoundary key={route}>
        {/* key: remount on day change so every mode starts from fresh state at midnight */}
        {Mode ? <Mode key={`${route}:${day}`} day={day} /> : <Home day={day} />}
      </ErrorBoundary>
    </Layout>
  )
}

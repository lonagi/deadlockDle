import { Suspense } from 'react'
import { Layout } from './components/Layout'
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
      {mode ? (
        <Suspense fallback={<div className="dd-loading" aria-busy="true" />}>
          {/* key: remount on day change so every mode starts from fresh state at midnight */}
          <mode.Component key={`${mode.id}:${day}`} day={day} />
        </Suspense>
      ) : (
        <Home day={day} />
      )}
    </Layout>
  )
}

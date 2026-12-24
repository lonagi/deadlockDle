import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './styles/app.css'
import App from './App.tsx'
import { I18nProvider } from './lib/i18n'
import { ErrorBoundary } from './components/ErrorBoundary'
import { installLinkInterception } from './lib/router'

// Same-site page links switch pages in place (History API) instead of reloading.
installLinkInterception()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Outer boundary: even a crash in the header/layout shows a recovery card, not a blank page. */}
    <ErrorBoundary>
      <I18nProvider>
        <App />
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import './styles/app.css'
import App from './App.tsx'
import { I18nProvider } from './lib/i18n'

// After a new deploy, lazy chunks of the old build are gone (404). Reload once to get the new
// build; the sessionStorage flag prevents a reload loop if the chunk is genuinely broken.
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'ddle:reloaded-for-chunk'
  try {
    if (sessionStorage.getItem(KEY)) return
    sessionStorage.setItem(KEY, '1')
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})
window.addEventListener('load', () => {
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem('ddle:reloaded-for-chunk')
    } catch {
      /* ignore */
    }
  }, 10_000)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
)

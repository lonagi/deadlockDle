import { useEffect, useState } from 'react'

/** Hash routing (#/classic) — works on GitHub Pages without 404 tricks. */
export function currentRoute(): string {
  const raw = window.location.hash.replace(/^#\/?/, '')
  return raw.split(/[?#]/)[0].replace(/\/+$/, '')
}

export function navigate(route: string): void {
  const target = `#/${route.replace(/^\/+/, '')}`
  if (window.location.hash !== target) window.location.hash = target
  else window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function useRoute(): string {
  const [route, setRoute] = useState(currentRoute)
  useEffect(() => {
    const onChange = () => {
      setRoute(currentRoute())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function href(route: string): string {
  return `#/${route}`
}

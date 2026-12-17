/** Resolves a data path like "img/heroes/abrams/icon.webp" against the site base (/deadlockDle/). */
export function asset(path: string | undefined | null): string {
  if (!path) return ''
  if (/^(https?:)?\/\//.test(path) || path.startsWith('data:')) return path
  return import.meta.env.BASE_URL + path.replace(/^\/+/, '')
}

/** Public URL of the site (used in share texts). */
export const SITE_URL = 'https://lonagi.github.io/deadlockDle/'
export const REPO_URL = 'https://github.com/lonagi/deadlockDle'

/** "#c93c26" → "201 60 38" (rgb triplet for the theme's --hero custom property). */
export function heroRgb(hex: string | undefined | null): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return '239 224 190'
  const n = parseInt(m[1], 16)
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
}

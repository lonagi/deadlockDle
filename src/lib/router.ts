import { useSyncExternalStore } from 'react'
import { DEFAULT_LANG, PAGE_IDS, pagePath, parsePagePath, type PageId, type SeoLang } from '../seo/site'
import { keys, readJSON, writeJSON } from './storage'

/**
 * Path routing: every page has a real URL (/deadlockDle/classic/, /deadlockDle/en/classic/), so search
 * engines index each mode in each language. GitHub Pages serves a prerendered index.html for every
 * page (scripts/prerender.mjs); in the browser, internal links are handled with the History API.
 *
 * A route is '' (home), a mode id ('classic', 'splash'…) or NOT_FOUND. The language is part of the URL.
 */
export const NOT_FOUND = 'not-found'

export interface RouteState {
  route: string
  lang: SeoLang
}

const BASE = import.meta.env.BASE_URL

const pageToRoute = (page: PageId): string => (page === 'home' ? '' : page)
const routeToPage = (route: string): PageId => (route === '' ? 'home' : (PAGE_IDS as readonly string[]).includes(route) ? (route as PageId) : 'home')

function readLocation(): RouteState {
  const { page, lang } = parsePagePath(window.location.pathname, BASE)
  return { route: page ? pageToRoute(page) : NOT_FOUND, lang }
}

/** The language the player explicitly picked last time (set by the language menu), if any. */
export function storedLang(): SeoLang | null {
  const lang = readJSON<{ lang?: string }>(keys.settings(), {}).lang
  return lang === 'ru' || lang === 'en' ? lang : null
}

/** Language a first-time visitor's browser asks for (Russian for ru/uk/be/kk, English otherwise). */
export function browserLang(): SeoLang {
  const nav = typeof navigator !== 'undefined' ? (navigator.language || '').toLowerCase() : ''
  return !nav || ['ru', 'uk', 'be', 'kk'].some((p) => nav.startsWith(p)) ? 'ru' : 'en'
}

export function rememberLang(lang: SeoLang): void {
  writeJSON(keys.settings(), { ...readJSON<object>(keys.settings(), {}), lang })
}

const atBareRoot = (): boolean => {
  const { route, lang } = readLocation()
  return route === '' && lang === DEFAULT_LANG
}

/** Old links (/deadlockDle/#/classic, from the hash-routing days) become real URLs. */
function upgradeLegacyLink(): boolean {
  const legacy = atBareRoot() && /^#\/([a-z]*)\/?$/i.exec(window.location.hash)
  if (!legacy) return false
  const lang = storedLang() ?? browserLang()
  window.history.replaceState(null, '', pagePath(routeToPage(legacy[1].toLowerCase()), lang, BASE))
  return true
}

/**
 * The bare site address opens in English for players who picked English before. Every other URL keeps
 * its own language: a shared link must open as it was shared, and search engines ask sites not to
 * redirect between language versions.
 */
function openPreferredLanguage(): void {
  if (!atBareRoot()) return
  const here = readLocation()
  const preferred = storedLang()
  if (preferred && preferred !== here.lang) {
    window.history.replaceState(null, '', pagePath('home', preferred, BASE) + window.location.search)
  }
}

let current: RouteState = { route: '', lang: DEFAULT_LANG }
const listeners = new Set<() => void>()

function update(scroll: boolean): void {
  const next = readLocation()
  if (next.route === current.route && next.lang === current.lang) return
  current = next
  if (scroll) window.scrollTo({ top: 0 })
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  if (!upgradeLegacyLink()) openPreferredLanguage()
  current = readLocation()
  // Back/forward, and an old #/ link pasted into a tab where the site is already open.
  window.addEventListener('popstate', () => {
    upgradeLegacyLink()
    update(true)
  })
}

/** Absolute site path of a route in a language (current language by default). */
export function href(route: string, lang: SeoLang = current.lang): string {
  return pagePath(routeToPage(route), lang, BASE)
}

/**
 * Goes to a route without reloading the page (current language unless given). Following a link to the
 * other language counts as choosing it, so the choice is remembered.
 */
export function navigate(route: string, lang: SeoLang = current.lang): void {
  if (lang !== current.lang) rememberLang(lang)
  const target = href(route, lang)
  if (target === window.location.pathname) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  window.history.pushState(null, '', target)
  update(true)
}

export function getRouteState(): RouteState {
  return current
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useRouteState(): RouteState {
  return useSyncExternalStore(subscribe, getRouteState, getRouteState)
}

/**
 * Plain <a href> links work everywhere (and for crawlers); this makes same-site page links switch
 * pages in place instead of reloading. Modified clicks (new tab etc.), downloads, external links and
 * anything that is not a page keep the browser's default behaviour.
 */
export function installLinkInterception(): void {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.('a')
    if (!a || !a.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
    const url = new URL(a.href, window.location.href)
    if (url.origin !== window.location.origin || url.hash) return
    const { page, lang } = parsePagePath(url.pathname, BASE)
    if (!page) return
    e.preventDefault()
    navigate(pageToRoute(page), lang)
  })
}

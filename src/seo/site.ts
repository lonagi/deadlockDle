// URL scheme of the site, shared by the app (router, <head> tags) and scripts/prerender.mjs.
// Node imports this file directly (type stripping), so it must not import anything and may only
// use erasable TypeScript syntax (no enums/namespaces).
//
//   /deadlockDle/            Russian home        /deadlockDle/en/            English home
//   /deadlockDle/classic/    Russian Classic     /deadlockDle/en/classic/    English Classic
//   … one physical, prerendered index.html per page and language (see scripts/prerender.mjs).

export type SeoLang = 'ru' | 'en'
export type PageId = 'home' | 'classic' | 'ability' | 'quote' | 'voice' | 'splash' | 'emoji' | 'item'

export const LANGS: readonly SeoLang[] = ['ru', 'en']
/** Language served at the root (no prefix). */
export const DEFAULT_LANG: SeoLang = 'ru'
/** hreflang x-default: the version for people who search in neither language. */
export const X_DEFAULT_LANG: SeoLang = 'en'

export const SITE_ORIGIN = 'https://lonagi.github.io'
export const SITE_BASE = '/deadlockDle/'
export const SITE_URL = SITE_ORIGIN + SITE_BASE
export const SITE_NAME = 'deadlockDle'

export const PAGE_IDS: readonly PageId[] = ['home', 'classic', 'ability', 'quote', 'voice', 'splash', 'emoji', 'item']

/** URL slug of each page ('' = home). The Art mode is called "splash" inside the app. */
export const SLUGS: Readonly<Record<PageId, string>> = {
  home: '',
  classic: 'classic',
  ability: 'ability',
  quote: 'quote',
  voice: 'voice',
  splash: 'art',
  emoji: 'emoji',
  item: 'item',
}

const PAGE_BY_SLUG = new Map<string, PageId>(PAGE_IDS.map((p) => [SLUGS[p], p]))

/** Site-relative path of a page, always with a trailing slash: "/deadlockDle/en/classic/". */
export function pagePath(page: PageId, lang: SeoLang, base: string = SITE_BASE): string {
  const prefix = lang === DEFAULT_LANG ? '' : `${lang}/`
  const slug = SLUGS[page]
  return `${base}${prefix}${slug ? `${slug}/` : ''}`
}

/** Absolute URL of a page (canonical, hreflang, sitemap, share links). */
export function pageUrl(page: PageId, lang: SeoLang): string {
  return SITE_ORIGIN + pagePath(page, lang)
}

/** Open Graph locale per language. */
export const OG_LOCALE: Readonly<Record<SeoLang, string>> = { ru: 'ru_RU', en: 'en_US' }

/** Social preview image of a page (1200×630 JPEG in public/og/, made by scripts/og-images.mjs). */
export function ogImagePath(page: PageId, lang: SeoLang): string {
  return `og/${lang}-${page}.jpg`
}
export function ogImageUrl(page: PageId, lang: SeoLang): string {
  return SITE_URL + ogImagePath(page, lang)
}
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const

/**
 * Reads a pathname back into a page and language. `page` is null for anything that is not a page
 * (a typo, an old path…), so the caller can show "not found". "/deadlockDle" and "index.html" count
 * as the home page; a missing trailing slash is accepted.
 */
export function parsePagePath(pathname: string, base: string = SITE_BASE): { page: PageId | null; lang: SeoLang } {
  const baseNoSlash = base.replace(/\/$/, '')
  let rest: string
  if (pathname === baseNoSlash) rest = ''
  else if (pathname.startsWith(base)) rest = pathname.slice(base.length)
  else return { page: null, lang: DEFAULT_LANG }
  const parts = rest.split('/').filter((p) => p && p !== 'index.html')
  let lang: SeoLang = DEFAULT_LANG
  const first = parts[0]
  if (first && first !== DEFAULT_LANG && (LANGS as readonly string[]).includes(first)) {
    lang = first as SeoLang
    parts.shift()
  }
  if (parts.length === 0) return { page: 'home', lang }
  if (parts.length === 1) return { page: PAGE_BY_SLUG.get(parts[0].toLowerCase()) ?? null, lang }
  return { page: null, lang }
}

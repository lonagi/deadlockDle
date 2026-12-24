// Keeps <head> in step with the page while the player navigates inside the app. The prerendered HTML
// (scripts/prerender.mjs) already ships the same tags for every page, so crawlers that do not run
// JavaScript see them too; this only matters after in-app navigation and for the "not found" page.
import { COPY, NOT_FOUND_COPY } from './content'
import { LANGS, OG_LOCALE, X_DEFAULT_LANG, ogImageUrl, pageUrl, type PageId, type SeoLang } from './site'

function setMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function removeMeta(attr: 'name' | 'property', key: string): void {
  document.head.querySelector(`meta[${attr}="${key}"]`)?.remove()
}

function setLink(rel: string, href: string, hreflang?: string): void {
  const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`
  let el = document.head.querySelector<HTMLLinkElement>(selector)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    if (hreflang) el.hreflang = hreflang
    document.head.appendChild(el)
  }
  el.href = href
}

/** Title, description, canonical, hreflang and Open Graph tags of a page (null = "not found"). */
export function applyHead(page: PageId | null, lang: SeoLang): void {
  document.documentElement.lang = lang
  if (!page) {
    document.title = NOT_FOUND_COPY[lang].title
    setMeta('name', 'robots', 'noindex')
    document.head.querySelectorAll('link[rel="canonical"], link[rel="alternate"][hreflang]').forEach((el) => el.remove())
    return
  }
  const copy = COPY[page][lang]
  document.title = copy.title
  removeMeta('name', 'robots')
  setMeta('name', 'description', copy.description)
  const url = pageUrl(page, lang)
  setLink('canonical', url)
  for (const l of LANGS) setLink('alternate', pageUrl(page, l), l)
  setLink('alternate', pageUrl(page, X_DEFAULT_LANG), 'x-default')
  setMeta('property', 'og:url', url)
  setMeta('property', 'og:title', copy.title)
  setMeta('property', 'og:description', copy.description)
  setMeta('property', 'og:locale', OG_LOCALE[lang])
  setMeta('property', 'og:image', ogImageUrl(page, lang))
  setMeta('name', 'twitter:title', copy.title)
  setMeta('name', 'twitter:description', copy.description)
  setMeta('name', 'twitter:image', ogImageUrl(page, lang))
}

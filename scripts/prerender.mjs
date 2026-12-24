#!/usr/bin/env node
// Static HTML for every page and language, written after `vite build` (npm run build runs it).
//
// GitHub Pages has no server-side rendering and answers unknown paths with 404.html (HTTP 404), so every
// real page must exist as a file: dist/index.html, dist/classic/index.html, …, dist/en/index.html,
// dist/en/classic/index.html, … Each one carries its own <title>, description, canonical, hreflang,
// Open Graph/Twitter tags and JSON-LD, plus real text content in #root (headline, intro, how to play,
// links to every mode, FAQ). Crawlers that do not run JavaScript (and social link previews) read that;
// in the browser React replaces #root with the app on start-up (createRoot, same content).
//
// Also writes: 404.html (noindex, the app shows a "not found" page), sitemap.xml (with hreflang),
// robots.txt and site.webmanifest.
//
//   node scripts/prerender.mjs [--dist dist]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COPY, FAQ, NOT_FOUND_COPY, UI, VERIFICATION } from '../src/seo/content.ts'
import {
  DEFAULT_LANG,
  LANGS,
  OG_IMAGE_SIZE,
  OG_LOCALE,
  PAGE_IDS,
  SITE_BASE,
  SITE_NAME,
  SITE_URL,
  X_DEFAULT_LANG,
  ogImageUrl,
  pagePath,
  pageUrl,
} from '../src/seo/site.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distArg = process.argv.indexOf('--dist')
const dist = resolve(root, distArg > 0 ? process.argv[distArg + 1] : 'dist')
const MODES = PAGE_IDS.filter((p) => p !== 'home')
const REPO_URL = 'https://github.com/lonagi/deadlockDle'

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
/** JSON for a <script type="application/ld+json"> block (no "</script>" breakout). */
const ld = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`

// ---------- <head> ----------

function jsonLd(page, lang) {
  const c = COPY[page][lang]
  const url = pageUrl(page, lang)
  const home = pageUrl('home', lang)
  const blocks = []
  if (page === 'home') {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${SITE_URL}#website`,
      name: SITE_NAME,
      alternateName: lang === 'ru' ? ['Дедлокдл', 'deadlockdle'] : ['deadlockdle', 'Deadlock Dle'],
      url: home,
      inLanguage: lang,
      description: c.description,
    })
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      '@id': `${SITE_URL}#game`,
      name: SITE_NAME,
      url: home,
      description: c.description,
      inLanguage: LANGS,
      genre: lang === 'ru' ? ['Головоломка', 'Викторина'] : ['Puzzle', 'Trivia'],
      gamePlatform: 'Web browser',
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      image: ogImageUrl('home', lang),
      about: { '@type': 'VideoGame', name: 'Deadlock', publisher: { '@type': 'Organization', name: 'Valve' } },
    })
  } else {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: home },
        { '@type': 'ListItem', position: 2, name: c.name, item: url },
      ],
    })
  }
  return blocks.map(ld).join('\n    ')
}

function headTags(page, lang) {
  const c = COPY[page][lang]
  const url = pageUrl(page, lang)
  const img = ogImageUrl(page, lang)
  const tags = [
    `<link rel="canonical" href="${url}" />`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${pageUrl(page, l)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${pageUrl(page, X_DEFAULT_LANG)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${esc(c.title)}" />`,
    `<meta property="og:description" content="${esc(c.description)}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${OG_IMAGE_SIZE.width}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE_SIZE.height}" />`,
    `<meta property="og:image:alt" content="${esc(c.title)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...LANGS.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(c.title)}" />`,
    `<meta name="twitter:description" content="${esc(c.description)}" />`,
    `<meta name="twitter:image" content="${img}" />`,
  ]
  if (page === 'home' && lang === DEFAULT_LANG) {
    if (VERIFICATION.google) tags.push(`<meta name="google-site-verification" content="${esc(VERIFICATION.google)}" />`)
    if (VERIFICATION.yandex) tags.push(`<meta name="yandex-verification" content="${esc(VERIFICATION.yandex)}" />`)
  }
  tags.push(jsonLd(page, lang))
  return tags.join('\n    ')
}

// ---------- #root content (same classes as the app, so the first paint already looks right) ----------

function wordmark(lang) {
  return `<a class="dd-wordmark" href="${pagePath('home', lang)}"><span class="dd-wordmark__sigil" aria-hidden="true"></span><span class="dd-wordmark__text">deadlock<em>Dle</em></span></a>`
}

function header(page, lang) {
  const u = UI[lang]
  const other = LANGS.find((l) => l !== lang)
  const links = MODES.map(
    (m) => `<a class="dd-nav-link" href="${pagePath(m, lang)}"${m === page ? ' aria-current="page"' : ''}>${esc(COPY[m][lang].name)}</a>`,
  ).join('')
  return `<header class="dd-header"><div class="dd-header__inner">
  ${wordmark(lang)}
  <nav class="dd-header__nav" aria-label="${esc(u.modes)}">${links}</nav>
  <div class="dd-header__actions"><a class="dd-lang__btn" href="${pagePath(page, other)}" hreflang="${other}" lang="${other}">${other.toUpperCase()}</a></div>
</div></header>`
}

function footer(lang) {
  const u = UI[lang]
  const modes = MODES.map((m) => `<li><a href="${pagePath(m, lang)}">${esc(COPY[m][lang].name)}</a></li>`).join('')
  return `<footer class="dd-footer">
  <div class="dd-container dd-footer__inner">
    <div class="dd-footer__about">${wordmark(lang)}<p>${esc(u.footerAbout)}</p><p>${esc(u.disclaimer)}</p></div>
    <div class="dd-footer__cols">
      <div class="dd-footer__col"><h3>${esc(u.modes)}</h3><ul>${modes}</ul></div>
      <div class="dd-footer__col"><h3>${esc(u.project)}</h3><ul><li><a href="${REPO_URL}" rel="noreferrer">${esc(u.sourceCode)}</a></li><li><a href="${REPO_URL}/issues" rel="noreferrer">${esc(u.reportBug)}</a></li></ul></div>
      <div class="dd-footer__col"><h3>${esc(u.data)}</h3><ul><li><a href="https://deadlock-api.com" rel="noreferrer">Deadlock API</a></li><li><a href="https://deadlock.wiki" rel="noreferrer">Deadlock Wiki</a></li></ul></div>
    </div>
  </div>
  <div class="dd-container dd-footer__bottom"><span>© 2026 deadlockDle</span><span aria-hidden="true">·</span><span>${esc(u.bottomLine)}</span></div>
</footer>`
}

function modeCards(lang) {
  return MODES.map(
    (m) =>
      `<a class="dd-nav-mode__item" href="${pagePath(m, lang)}"><span class="dd-nav-mode__title">${esc(COPY[m][lang].name)}</span><span class="dd-nav-mode__desc">${esc(COPY[m][lang].card)}</span></a>`,
  ).join('\n      ')
}

function homeMain(lang) {
  const c = COPY.home[lang]
  const u = UI[lang]
  const faq = FAQ[lang]
    .map((f, i) => `<details class="dd-accordion"${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><div class="dd-accordion__body">${esc(f.a)}</div></details>`)
    .join('\n      ')
  return `<div class="dd-home">
  <section class="dd-container dd-hero"><div class="dd-hero__copy">
    <h1 class="dd-hero__title">${esc(c.h1)} <span class="dd-accent">${esc(c.h1Accent ?? '')}</span></h1>
    <p class="dd-hero__lead">${esc(c.lead)}</p>
    <div class="dd-hero__ctas"><a class="dd-btn dd-btn--primary dd-btn--cta" href="${pagePath('classic', lang)}">${esc(u.startClassic)}</a></div>
    <p class="dd-hero__meta">${esc(u.heroMeta)}</p>
  </div></section>
  <section class="dd-container dd-section" id="modes">
    <p class="dd-eyebrow">${esc(u.modes)}</p>
    <h2 class="dd-section__title">${esc(u.modesTitle)}</h2>
    <p class="dd-section__lead">${esc(u.modesLead)}</p>
    <nav class="dd-nav-mode" aria-label="${esc(u.modes)}">
      ${modeCards(lang)}
    </nav>
  </section>
  <section class="dd-container dd-section dd-faq">
    <div class="dd-faq__intro"><p class="dd-eyebrow">${esc(u.faqEyebrow)}</p><h2 class="dd-section__title">${esc(u.faqTitle)}</h2></div>
    <div class="dd-faq__list">
      ${faq}
    </div>
  </section>
</div>`
}

function aboutSection(page, lang) {
  const c = COPY[page][lang]
  const u = UI[lang]
  const others = MODES.filter((m) => m !== page)
    .map((m) => `<a href="${pagePath(m, lang)}">${esc(COPY[m][lang].name)}</a>`)
    .join(' ')
  return `<section class="dd-about">
      <h2 class="dd-about__title">${esc(c.about.heading)}</h2>
      ${c.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n      ')}
      <p class="dd-about__links"><span>${esc(u.otherModes)}:</span> ${others}</p>
    </section>`
}

function modeMain(page, lang) {
  const c = COPY[page][lang]
  const u = UI[lang]
  return `<div class="dd-container dd-container--narrow"><div class="dd-mode">
    <header class="dd-mode-head"><div class="dd-mode-head__text">
      <p class="dd-eyebrow">${esc(u.dailyPuzzle)}</p>
      <h1 class="dd-mode-head__title">${esc(c.h1)}</h1>
      <p class="dd-mode-head__lead">${esc(c.lead)}</p>
    </div></header>
    <section class="dd-clue dd-prompt"><p class="dd-muted">${esc(u.loading)}</p><noscript><p>${esc(u.noscript)}</p></noscript></section>
    ${aboutSection(page, lang)}
  </div></div>`
}

function body(page, lang) {
  return `<div class="dd-static">
${header(page, lang)}
<main class="dd-main"><div class="dd-page-art" aria-hidden="true"></div>
${page === 'home' ? homeMain(lang) : modeMain(page, lang)}
</main>
${footer(lang)}
</div>`
}

function notFoundBody(lang) {
  const n = NOT_FOUND_COPY[lang]
  const links = PAGE_IDS.map((p) => `<li><a href="${pagePath(p, lang)}">${esc(p === 'home' ? n.home : COPY[p][lang].name)}</a></li>`).join('')
  return `<div class="dd-static">
${header('home', lang)}
<main class="dd-main"><div class="dd-container dd-container--narrow dd-notfound"><h1 class="dd-mode-head__title">${esc(n.h1)}</h1><p class="dd-muted">${esc(n.text)}</p><ul>${links}</ul></div></main>
${footer(lang)}
</div>`
}

// ---------- assemble ----------

const template = readFileSync(join(dist, 'index.html'), 'utf8')
for (const marker of ['<!--dd-seo-head-->', '<!--dd-seo-body-->']) {
  if (!template.includes(marker)) throw new Error(`dist/index.html has no ${marker} marker (see index.html)`)
}

function render({ lang, title, description, head, rootHtml, robots }) {
  let html = template
    .replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, () => `<meta name="description" content="${esc(description)}" />`)
    .replace('<!--dd-seo-head-->', () => [robots ? `<meta name="robots" content="${robots}" />` : '', head].filter(Boolean).join('\n    '))
  // Replace the boot placeholder (everything between the markers) with the page content.
  html = html.replace(/<!--dd-seo-body-->[\s\S]*?<!--\/dd-seo-body-->/, () => rootHtml)
  return html
}

const written = []
for (const lang of LANGS) {
  for (const page of PAGE_IDS) {
    const c = COPY[page][lang]
    const html = render({ lang, title: c.title, description: c.description, head: headTags(page, lang), rootHtml: body(page, lang) })
    const rel = pagePath(page, lang).slice(SITE_BASE.length)
    const file = join(dist, rel, 'index.html')
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, html)
    written.push(rel || '/')
  }
}

// 404.html: GitHub Pages serves it (status 404) for every unknown path; the app then shows its own
// "not found" page in the URL's language, so this static fallback is Russian with a link to English.
writeFileSync(
  join(dist, '404.html'),
  render({
    lang: DEFAULT_LANG,
    title: NOT_FOUND_COPY[DEFAULT_LANG].title,
    description: COPY.home[DEFAULT_LANG].description,
    head: '',
    rootHtml: notFoundBody(DEFAULT_LANG),
    robots: 'noindex',
  }),
)

// sitemap.xml with hreflang alternates. No lastmod on purpose: a build date that moves on every deploy
// while the page text stays the same teaches search engines to ignore it.
const urls = LANGS.flatMap((lang) =>
  PAGE_IDS.map((page) => {
    const alts = [...LANGS.map((l) => [l, pageUrl(page, l)]), ['x-default', pageUrl(page, X_DEFAULT_LANG)]]
      .map(([l, u]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`)
      .join('\n')
    return `  <url>\n    <loc>${pageUrl(page, lang)}</loc>\n${alts}\n  </url>`
  }),
)
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
)

// robots.txt: crawlers only read the one at the host root (lonagi.github.io/robots.txt, a different
// repository). This copy documents the sitemap and is used if the site ever moves to its own domain.
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`)

writeFileSync(
  join(dist, 'site.webmanifest'),
  JSON.stringify(
    {
      name: `${SITE_NAME} — ${COPY.home[DEFAULT_LANG].h1}`,
      short_name: SITE_NAME,
      description: COPY.home[DEFAULT_LANG].description,
      lang: DEFAULT_LANG,
      start_url: SITE_BASE,
      scope: SITE_BASE,
      display: 'standalone',
      background_color: '#110f0e',
      theme_color: '#110f0e',
      icons: [
        { src: `${SITE_BASE}favicon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${SITE_BASE}icon-512.png`, sizes: '512x512', type: 'image/png' },
        { src: `${SITE_BASE}favicon.svg`, sizes: 'any', type: 'image/svg+xml' },
      ],
    },
    null,
    2,
  ) + '\n',
)

console.log(`prerender: ${written.length} pages (${written.join(', ')}), 404.html, sitemap.xml, robots.txt, site.webmanifest`)

#!/usr/bin/env node
// Checks the built site the way a crawler sees it (npm run build runs it last, so a broken page never
// gets deployed): every page exists as a file, has one title/description/canonical/H1, hreflang links
// that point back at each other, valid JSON-LD, an existing preview image, and no dead internal links.
//
//   node scripts/check-seo.mjs [--dist dist]
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { INDEXNOW_KEY } from '../src/seo/content.ts'
import { LANGS, PAGE_IDS, SITE_BASE, SITE_ORIGIN, SITE_URL, X_DEFAULT_LANG, pagePath, pageUrl } from '../src/seo/site.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const i = process.argv.indexOf('--dist')
const dist = resolve(root, i > 0 ? process.argv[i + 1] : 'dist')
const errors = []
const all = (html, re) => [...html.matchAll(re)].map((m) => m[1])

/** File GitHub Pages would serve for a site path ("…/" = its index.html), or null. */
function fileFor(path) {
  if (!path.startsWith(SITE_BASE)) return null
  let file = join(dist, decodeURIComponent(path.slice(SITE_BASE.length)))
  if (path.endsWith('/')) file = join(file, 'index.html')
  return existsSync(file) && statSync(file).isFile() ? file : null
}

const titles = new Map()
const descriptions = new Map()
for (const lang of LANGS) {
  for (const page of PAGE_IDS) {
    const path = pagePath(page, lang)
    const fail = (msg) => errors.push(`${path}: ${msg}`)
    const file = fileFor(path)
    if (!file) {
      fail('no HTML file')
      continue
    }
    const html = readFileSync(file, 'utf8')
    const one = (what, list) => {
      if (list.length !== 1 || !list[0]) fail(`expected one ${what}, found ${list.length}`)
      return list[0] ?? ''
    }
    const title = one('<title>', all(html, /<title>([^<]*)<\/title>/g))
    const description = one('description', all(html, /<meta name="description" content="([^"]*)"/g))
    if (titles.has(title)) fail(`same title as ${titles.get(title)}`)
    if (descriptions.has(description)) fail(`same description as ${descriptions.get(description)}`)
    titles.set(title, path)
    descriptions.set(description, path)
    one('<h1>', all(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g))
    if (!html.includes(`<html lang="${lang}">`)) fail(`<html lang> is not ${lang}`)
    if (/<meta name="robots"[^>]*noindex/.test(html)) fail('noindex on a real page')
    if (html.includes('dd-boot"') || html.includes('dd-seo-')) fail('page content was not inserted')

    const canonical = one('canonical', all(html, /<link rel="canonical" href="([^"]*)"/g))
    if (canonical !== pageUrl(page, lang)) fail(`canonical is ${canonical}`)
    const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]))
    const expected = { ...Object.fromEntries(LANGS.map((l) => [l, pageUrl(page, l)])), 'x-default': pageUrl(page, X_DEFAULT_LANG) }
    if (JSON.stringify(alternates) !== JSON.stringify(expected)) fail(`hreflang is ${JSON.stringify(alternates)}`)

    const image = one('og:image', all(html, /<meta property="og:image" content="([^"]*)"/g))
    if (!image.startsWith(SITE_URL) || !fileFor(image.slice(SITE_ORIGIN.length))) fail(`preview image missing: ${image}`)
    for (const json of all(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        JSON.parse(json)
      } catch (e) {
        fail(`invalid JSON-LD: ${e.message}`)
      }
    }
    for (const link of new Set(all(html, /(?:href|src)="(\/[^"#?]*)/g))) if (!fileFor(link)) fail(`dead link ${link}`)
    for (const other of PAGE_IDS) if (!html.includes(`href="${pagePath(other, lang)}"`)) fail(`no link to ${other}`)
  }
}

const notFound = fileFor(`${SITE_BASE}404.html`)
if (!notFound || !/<meta name="robots" content="noindex"/.test(readFileSync(notFound, 'utf8'))) errors.push('404.html missing or indexable')
const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8')
const locs = all(sitemap, /<loc>([^<]*)<\/loc>/g).sort()
const wanted = LANGS.flatMap((l) => PAGE_IDS.map((p) => pageUrl(p, l))).sort()
if (locs.join() !== wanted.join()) errors.push('sitemap.xml does not list exactly the site pages')
const key = fileFor(`${SITE_BASE}${INDEXNOW_KEY}.txt`)
if (!key || readFileSync(key, 'utf8').trim() !== INDEXNOW_KEY) errors.push('IndexNow key file missing or different')

if (errors.length) {
  console.error(`SEO check failed:\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
console.log(`SEO check OK: ${wanted.length} pages, hreflang, canonical, previews, links, sitemap.`)

#!/usr/bin/env node
// Tells IndexNow search engines (Bing, Yandex, …) that the pages changed. The deploy workflow runs it
// after a deploy that touched the page copy or layout. Google does not take part in IndexNow: it finds
// the pages through links and the sitemap submitted in Search Console.
//
//   node scripts/indexnow.mjs [--dry]
import { INDEXNOW_KEY } from '../src/seo/content.ts'
import { LANGS, PAGE_IDS, SITE_ORIGIN, SITE_URL, pageUrl } from '../src/seo/site.ts'

const body = {
  host: new URL(SITE_ORIGIN).host,
  key: INDEXNOW_KEY,
  // A key file outside the host root covers only URLs under its own directory, which is all we send.
  keyLocation: `${SITE_URL}${INDEXNOW_KEY}.txt`,
  urlList: LANGS.flatMap((lang) => PAGE_IDS.map((page) => pageUrl(page, lang))),
}
if (process.argv.includes('--dry')) {
  console.log(JSON.stringify(body, null, 2))
} else {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  console.log(`IndexNow: HTTP ${res.status} for ${body.urlList.length} URLs`)
  if (!res.ok) process.exitCode = 1
}

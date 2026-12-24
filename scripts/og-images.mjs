#!/usr/bin/env node
// Social preview images (Open Graph / Telegram / VK / Discord), 1200×630 JPEG, one per page and
// language: public/og/<lang>-<page>.jpg. Rendered from an HTML card with the site's own fonts and art
// by a local headless Chromium (Microsoft Edge or Chrome), then compressed with sharp.
//
//   node scripts/og-images.mjs            # all pages
//   node scripts/og-images.mjs home item  # only these pages
//   BROWSER=/path/to/chrome node scripts/og-images.mjs
//
// The images are committed, so this only needs re-running when the page copy (src/seo/content.ts)
// or the look changes. CI does not run it.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { COPY } from '../src/seo/content.ts'
import { LANGS, PAGE_IDS, OG_IMAGE_SIZE, ogImagePath } from '../src/seo/site.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fileUrl = (p) => pathToFileURL(join(root, p)).href

const BROWSERS = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)
const browser = BROWSERS.find((b) => existsSync(b))
if (!browser) {
  console.error('No Chromium-based browser found; set BROWSER=/path/to/chrome')
  process.exit(1)
}

// Mode icons: the same SVG as the app (src/components/icons.tsx), read from the source.
const iconsSrc = readFileSync(join(root, 'src/components/icons.tsx'), 'utf8')
function icon(name) {
  const m = new RegExp(`export const Icon${name} = \\(p: IconProps\\) => \\(\\s*<Svg \\{\\.\\.\\.p\\}>([\\s\\S]*?)</Svg>`).exec(iconsSrc)
  if (!m) throw new Error(`icon ${name} not found`)
  return `<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${m[1]}</svg>`
}
const ICON = { classic: 'Classic', ability: 'Ability', quote: 'Quote', voice: 'Voice', splash: 'Splash', emoji: 'Emoji', item: 'Item' }

/** Three hero portraits per card (fixed, never tied to a daily answer). */
const HEROES = {
  home: ['haze', 'abrams', 'lady-geist'],
  classic: ['infernus', 'seven', 'vindicta'],
  ability: ['dynamo', 'kelvin', 'mo-and-krill'],
  quote: ['grey-talon', 'ivy', 'paradox'],
  voice: ['mcginnis', 'pocket', 'warden'],
  splash: ['bebop', 'viscous', 'yamato'],
  emoji: ['lash', 'shiv', 'wraith'],
  item: ['holliday', 'calico', 'sinclair'],
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function card(page, lang) {
  const c = COPY[page][lang]
  const heroes = HEROES[page]
    .filter((h) => existsSync(join(root, `public/img/heroes/${h}/card.webp`)))
    .map((h, i) => `<img class="h h${i}" src="${fileUrl(`public/img/heroes/${h}/card.webp`)}" alt="">`)
    .join('')
  const title =
    page === 'home'
      ? `${escape(c.h1)} <span class="accent">${escape(c.h1Accent ?? '')}</span>`
      : escape(c.name)
  const kicker = lang === 'ru' ? 'Режим · загадка дня' : 'Mode · daily puzzle'
  const sub =
    page !== 'home'
      ? c.lead
      : lang === 'ru'
        ? 'По свойствам, умению, цитате, голосу, арту и эмодзи. Бесплатно и без регистрации.'
        : 'From clues, an ability, a quote, a voice line, art and emoji. Free, no sign-up.'
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
@font-face{font-family:'DD Display';font-weight:600 900;src:url('${fileUrl('src/styles/fonts/piazzolla-latin-opsz-wght.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:'Geist';font-weight:100 900;src:url('${fileUrl('src/styles/fonts/geist-cyrillic-wght-normal.woff2')}') format('woff2');unicode-range:U+0400-045F}
@font-face{font-family:'Geist';font-weight:100 900;src:url('${fileUrl('src/styles/fonts/geist-latin-wght-normal.woff2')}') format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box}
html,body{margin:0;width:${OG_IMAGE_SIZE.width}px;height:${OG_IMAGE_SIZE.height}px;overflow:hidden;background:#110f0e}
body{position:relative;font-family:Geist,system-ui,sans-serif;color:#fcf9f2}
.art{position:absolute;inset:0;background:url('${fileUrl('public/img/bg/cityscape-bw.webp')}') center 30%/cover;opacity:.32;filter:sepia(.6) saturate(1.4);-webkit-mask-image:radial-gradient(110% 100% at 85% 15%,#000 20%,transparent 75%)}
.heroes{position:absolute;right:28px;bottom:-6px;width:560px;height:560px}
.h{position:absolute;bottom:0;height:430px;filter:drop-shadow(0 24px 40px rgba(0,0,0,.7));-webkit-mask-image:linear-gradient(90deg,transparent,#000 22%,#000 86%,transparent)}
.h0{right:300px;height:380px;opacity:.9}.h1{right:150px;height:470px;z-index:2}.h2{right:0;height:400px;opacity:.9}
.fade{position:absolute;inset:0;background:linear-gradient(90deg,#110f0e 0%,#110f0e 38%,rgba(17,15,14,.55) 62%,rgba(17,15,14,0) 85%),linear-gradient(0deg,rgba(17,15,14,.75),transparent 35%);z-index:3}
.content{position:absolute;z-index:4;left:72px;top:60px;bottom:64px;width:660px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font:700 32px/1 'DD Display','Segoe UI',system-ui;color:#fcf9f2}
.brand em{font-style:normal;color:#efe0be}
.sigil{position:relative;width:40px;height:40px;border-radius:50%;background:radial-gradient(circle,#efe0be 0 14%,transparent 15%),radial-gradient(circle,transparent 0 40%,#efe0be 41% 47%,transparent 48%),#110f0e;box-shadow:inset 0 0 0 3px #efe0be}
.sigil:before{content:'';position:absolute;inset:22%;border:2px solid #efe0be;transform:rotate(45deg)}
.main{margin-top:auto}
.kicker{display:flex;align-items:center;gap:16px;font:500 24px/1.3 Geist,system-ui;color:#a3a3a3}
.icon{display:grid;place-items:center;width:72px;height:72px;border-radius:16px;background:#2d2725;color:#d9b768}
h1{margin:18px 0 0;font:700 ${page === 'home' ? 74 : 96}px/.98 'DD Display','Segoe UI',system-ui,sans-serif;letter-spacing:-.02em;color:#fcf9f2}
.accent{color:#efe0be}
.sub{margin-top:22px;max-width:600px;font:400 25px/1.42 Geist,system-ui,sans-serif;color:#b5b0a8}
.url{margin-top:30px;display:inline-flex;align-self:flex-start;padding:8px 16px;border-radius:999px;border:1px solid #2e2e2e;background:rgba(28,26,24,.85);font:500 20px Geist,system-ui;color:#e7e2da}
</style></head><body>
<div class="art"></div><div class="heroes">${heroes}</div><div class="fade"></div>
<div class="content">
  <div class="brand"><span class="sigil"></span><span>deadlock<em>Dle</em></span></div>
  <div class="main">
    ${page === 'home' ? '' : `<div class="kicker"><span class="icon">${icon(ICON[page])}</span>${escape(kicker)}</div>`}
    <h1>${title}</h1>
    <p class="sub">${escape(sub)}</p>
    <span class="url">lonagi.github.io/deadlockDle</span>
  </div>
</div>
</body></html>`
}

const run = promisify(execFile)
const work = mkdtempSync(join(tmpdir(), 'ddle-og-'))
mkdirSync(join(root, 'public/og'), { recursive: true })

async function render(page, lang, profile) {
  const html = join(work, `${lang}-${page}.html`)
  const png = join(work, `${lang}-${page}.png`)
  writeFileSync(html, card(page, lang))
  // The window is larger than the card: headless browsers subtract their own frame from
  // --window-size, so the card is cut out of a bigger screenshot.
  await run(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--allow-file-access-from-files',
      '--force-device-scale-factor=1',
      `--user-data-dir=${profile}`,
      `--window-size=${OG_IMAGE_SIZE.width + 200},${OG_IMAGE_SIZE.height + 250}`,
      '--virtual-time-budget=3000',
      `--screenshot=${png}`,
      pathToFileURL(html).href,
    ],
    { timeout: 45_000 },
  )
  await sharp(png)
    .extract({ left: 0, top: 0, ...OG_IMAGE_SIZE })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(join(root, 'public', ogImagePath(page, lang)))
  console.log(`og: ${ogImagePath(page, lang)}`)
}

const only = process.argv.slice(2)
const queue = LANGS.flatMap((lang) => PAGE_IDS.filter((p) => !only.length || only.includes(p)).map((page) => [page, lang]))
const total = queue.length
try {
  // A few browsers at a time, each with its own throw-away profile.
  await Promise.all(
    [0, 1, 2, 3].map(async (n) => {
      for (let job = queue.shift(); job; job = queue.shift()) await render(...job, join(work, `profile-${n}`))
    }),
  )
  console.log(`${total} images in public/og/`)
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}

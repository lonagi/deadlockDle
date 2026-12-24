#!/usr/bin/env node
// PNG icons from public/favicon.svg: favicon-48/96/192 (Google shows a favicon in search results and
// wants a multiple of 48px), apple-touch-icon (180, opaque) and the web-manifest icons (192, 512).
// The PNGs are committed; re-run only when favicon.svg changes:  node scripts/icons.mjs
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const pub = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public')
const svg = readFileSync(join(pub, 'favicon.svg'))
const BG = '#110f0e'

const jobs = [
  ['favicon-48.png', 48, false],
  ['favicon-96.png', 96, false],
  ['favicon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, true], // iOS fills transparency with black and adds its own corners
]
for (const [name, size, opaque] of jobs) {
  let img = sharp(svg, { density: Math.ceil((72 * size) / 64) * 2 }).resize(size, size)
  if (opaque) img = img.flatten({ background: BG })
  await img.png({ compressionLevel: 9 }).toFile(join(pub, name))
  console.log(`icon: ${name}`)
}

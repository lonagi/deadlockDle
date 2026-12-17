#!/usr/bin/env node
// Downscales oversized downloaded images (hero background art is 4096px wide from the API).
// Idempotent: images already within limits are left alone. Usage: node scripts/optimize-images.mjs

import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

sharp.cache(false)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RULES = [
  // [relative glob-ish matcher, max width, webp quality]
  { test: (p) => /img[\\/]heroes[\\/][^\\/]+[\\/]background\.webp$/.test(p), maxWidth: 1600, quality: 72 },
  { test: (p) => /img[\\/]bg[\\/].+\.webp$/.test(p), maxWidth: 1920, quality: 75 },
]

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

let changed = 0
let saved = 0
for await (const file of walk(path.join(ROOT, 'public', 'img'))) {
  const rule = RULES.find((r) => r.test(file))
  if (!rule) continue
  // Work on buffers: on Windows libvips keeps file handles open, which blocks overwriting.
  const input = await readFile(file)
  const meta = await sharp(input).metadata()
  if (!meta.width || meta.width <= rule.maxWidth) continue
  const before = input.length
  const output = await sharp(input)
    .resize({ width: rule.maxWidth, withoutEnlargement: true })
    .webp({ quality: rule.quality, alphaQuality: 80 })
    .toBuffer()
  await writeFile(file, output)
  const after = output.length
  saved += before - after
  changed++
  console.log(`${path.relative(ROOT, file)}: ${meta.width}px ${(before / 1e6).toFixed(2)}MB -> ${rule.maxWidth}px ${(after / 1e6).toFixed(2)}MB`)
}
console.log(`optimized ${changed} images, saved ${(saved / 1e6).toFixed(1)} MB`)

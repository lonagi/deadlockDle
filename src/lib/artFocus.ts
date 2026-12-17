// Picks a zoom focus point on a (partly transparent) portrait so the zoomed-in view shows art,
// not empty background. Used by Splash mode and the Classic "Art" clue.

/** Focus point of a zoom, in percent of the image. */
export interface Focus {
  x: number
  y: number
}

/** Share of opaque pixels inside the window that is visible at zoom `s` around focus `f`. */
export function coverage(rgba: Uint8ClampedArray, w: number, h: number, f: Focus, s: number): number {
  // transform-origin at the focus point keeps it in place, so the window is [f - f/s, f + (100 - f)/s].
  const x0 = Math.max(0, Math.floor(((f.x - f.x / s) / 100) * w))
  const x1 = Math.min(w, Math.ceil(((f.x + (100 - f.x) / s) / 100) * w))
  const y0 = Math.max(0, Math.floor(((f.y - f.y / s) / 100) * h))
  const y1 = Math.min(h, Math.ceil(((f.y + (100 - f.y) / s) / 100) * h))
  let opaque = 0
  let total = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      total++
      if (rgba[(y * w + x) * 4 + 3] > 128) opaque++
    }
  }
  return total ? opaque / total : 0
}

/** Reads the image's pixels and returns the first candidate whose zoomed-in view is mostly opaque. */
export async function pickFocus(blob: Blob, candidates: Focus[], zoom: number, minCoverage: number): Promise<Focus> {
  // createImageBitmap, not HTMLImageElement.decode(): decode() can stall in background/hidden tabs.
  const bitmap = await createImageBitmap(blob)
  const w = bitmap.width
  const h = bitmap.height
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || !w || !h) {
    bitmap.close()
    return candidates[0]
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const { data } = ctx.getImageData(0, 0, w, h)
  let best = candidates[0]
  let bestCov = -1
  for (const f of candidates) {
    const cov = coverage(data, w, h, f, zoom)
    if (cov >= minCoverage) return f
    if (cov > bestCov) {
      bestCov = cov
      best = f
    }
  }
  return best
}

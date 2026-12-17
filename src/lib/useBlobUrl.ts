import { useEffect, useState } from 'react'

/**
 * Loads an asset and returns a blob: URL for it, so the original path (which contains the
 * hero/item slug) never appears in the DOM — "open image in new tab" or reading the markup
 * doesn't spoil the answer. Falls back to the plain URL if the fetch fails. Returns null while loading.
 */
export function useBlobUrl(src: string | null | undefined): string | null {
  const [loaded, setLoaded] = useState<{ src: string; url: string } | null>(null)
  useEffect(() => {
    if (!src) return
    let alive = true
    let made: string | null = null
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        if (!alive) return
        made = URL.createObjectURL(blob)
        setLoaded({ src, url: made })
      })
      .catch(() => {
        if (alive) setLoaded({ src, url: src })
      })
    return () => {
      alive = false
      if (made) {
        const revoked = made
        URL.revokeObjectURL(revoked)
        // Forget the revoked URL so re-opening the same asset doesn't render a dead blob.
        setLoaded((cur) => (cur && cur.url === revoked ? null : cur))
      }
    }
  }, [src])
  return src && loaded && loaded.src === src ? loaded.url : null
}

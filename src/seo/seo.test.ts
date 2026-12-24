import { describe, expect, it } from 'vitest'
import { COPY } from './content'
import { LANGS, PAGE_IDS, pagePath, pageUrl, parsePagePath } from './site'

describe('page URLs', () => {
  it('round-trips every page and language', () => {
    for (const lang of LANGS) for (const page of PAGE_IDS) expect(parsePagePath(pagePath(page, lang))).toEqual({ page, lang })
  })
  it('accepts a missing trailing slash and index.html', () => {
    expect(parsePagePath('/deadlockDle')).toEqual({ page: 'home', lang: 'ru' })
    expect(parsePagePath('/deadlockDle/en')).toEqual({ page: 'home', lang: 'en' })
    expect(parsePagePath('/deadlockDle/art')).toEqual({ page: 'splash', lang: 'ru' })
    expect(parsePagePath('/deadlockDle/en/classic/index.html')).toEqual({ page: 'classic', lang: 'en' })
  })
  it('reports unknown paths as not found, keeping the language', () => {
    expect(parsePagePath('/deadlockDle/nope/')).toEqual({ page: null, lang: 'ru' })
    expect(parsePagePath('/deadlockDle/en/classic/extra/')).toEqual({ page: null, lang: 'en' })
    expect(parsePagePath('/other/')).toEqual({ page: null, lang: 'ru' })
  })
  it('builds absolute URLs with a trailing slash', () => {
    expect(pageUrl('home', 'ru')).toBe('https://lonagi.github.io/deadlockDle/')
    expect(pageUrl('splash', 'en')).toBe('https://lonagi.github.io/deadlockDle/en/art/')
  })
})

describe('page copy', () => {
  it('fits search snippets', () => {
    for (const page of PAGE_IDS)
      for (const lang of LANGS) {
        const { title, description, h1, lead } = COPY[page][lang]
        expect(title.length, `${lang} ${page} title`).toBeLessThanOrEqual(66)
        expect(description.length, `${lang} ${page} description`).toBeLessThanOrEqual(162)
        expect(title).toContain('Deadlock')
        expect(h1 && lead).toBeTruthy()
      }
  })
})

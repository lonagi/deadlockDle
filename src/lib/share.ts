import { pageUrl, type PageId, type SeoLang } from '../seo/site'

export type Mark = 'correct' | 'partial' | 'wrong'

export const MARK_EMOJI: Record<Mark, string> = { correct: '🟩', partial: '🟧', wrong: '🟥' }

export interface ShareInput {
  modeTitle: string
  puzzleNumber: number
  tries: string
  /** Optional emoji rows (e.g. classic tiles), newest last. Long histories are truncated. */
  rows?: string[]
  extra?: string
  /** Page linked at the end ('classic', 'splash'…) and its language. */
  route: PageId
  lang: SeoLang
}

export function buildShareText(input: ShareInput): string {
  const lines = [`deadlockDle #${input.puzzleNumber} · ${input.modeTitle}`, `🎯 ${input.tries}`]
  if (input.rows?.length) {
    const rows = input.rows.length > 8 ? [...input.rows.slice(0, 7), '…', input.rows[input.rows.length - 1]] : input.rows
    lines.push(...rows)
  }
  if (input.extra) lines.push(input.extra)
  lines.push(pageUrl(input.route, input.lang))
  return lines.join('\n')
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

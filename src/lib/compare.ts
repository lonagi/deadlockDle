// Pure comparison helpers for the attribute-guessing modes (Classic, Item).

export type Mark = 'correct' | 'partial' | 'wrong'
/** Direction of the ANSWER relative to the guess: 'up' = the answer is higher/later. */
export type Arrow = 'up' | 'down' | null

export interface Verdict {
  mark: Mark
  arrow: Arrow
}

export function compareExact<T>(guess: T, answer: T): Verdict {
  return { mark: guess === answer ? 'correct' : 'wrong', arrow: null }
}

export function compareNumber(guess: number | null | undefined, answer: number | null | undefined): Verdict {
  if (guess == null || answer == null || Number.isNaN(guess) || Number.isNaN(answer)) {
    return { mark: guess === answer ? 'correct' : 'wrong', arrow: null }
  }
  if (guess === answer) return { mark: 'correct', arrow: null }
  return { mark: 'wrong', arrow: answer > guess ? 'up' : 'down' }
}

/** Sets: identical → correct, overlapping → partial, disjoint → wrong. */
export function compareSet(guess: readonly string[], answer: readonly string[]): Verdict {
  const g = new Set(guess)
  const a = new Set(answer)
  const same = g.size === a.size && [...g].every((x) => a.has(x))
  if (same) return { mark: 'correct', arrow: null }
  const overlap = [...g].some((x) => a.has(x))
  return { mark: overlap ? 'partial' : 'wrong', arrow: null }
}

/** Dates (YYYY-MM-DD): same day → correct, same year → partial (+arrow), else wrong (+arrow). */
export function compareDate(guess: string | null | undefined, answer: string | null | undefined): Verdict {
  if (!guess || !answer) return { mark: guess === answer ? 'correct' : 'wrong', arrow: null }
  if (guess === answer) return { mark: 'correct', arrow: null }
  const arrow: Arrow = answer > guess ? 'up' : 'down'
  const sameYear = guess.slice(0, 4) === answer.slice(0, 4)
  return { mark: sameYear ? 'partial' : 'wrong', arrow }
}

/** Damage source: same → correct; "hybrid" vs bullets/spirit → partial (it shares one side); bullets vs spirit → wrong. */
export function compareDamage(guess: string | null | undefined, answer: string | null | undefined): Verdict {
  if (!guess || !answer) return { mark: guess === answer ? 'correct' : 'wrong', arrow: null }
  if (guess === answer) return { mark: 'correct', arrow: null }
  return { mark: guess === 'hybrid' || answer === 'hybrid' ? 'partial' : 'wrong', arrow: null }
}

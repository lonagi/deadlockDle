import { asset } from '../lib/assets'

export interface GuessRow {
  id: number
  label: string
  icon?: string
  correct: boolean
  /** Optional small text on the right (e.g. "Абрамс" english name). */
  meta?: string
}

/** List of guesses, newest first (rows are passed oldest first), for the non-classic modes. */
export function GuessList({ rows, iconClassName }: { rows: GuessRow[]; iconClassName?: string }) {
  if (rows.length === 0) return null
  return (
    <ul className="dd-guesslist">
      {[...rows].reverse().map((r) => (
        <li key={r.id} className={`dd-guess-chip ${r.correct ? 'dd-guess-chip--correct' : 'dd-guess-chip--wrong'}`}>
          {r.icon && <img src={asset(r.icon)} alt="" className={iconClassName} />}
          <span>{r.label}</span>
          {r.meta && <span className="dd-guesslist__meta">{r.meta}</span>}
        </li>
      ))}
    </ul>
  )
}

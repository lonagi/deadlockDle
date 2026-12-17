import '../styles/modes/emoji.css'
import { useMemo, useState, type CSSProperties } from 'react'
import type { Hero } from '../data/types'
import { useI18n, type Lang } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, pools } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/** Every hero has exactly five emoji, ordered from the vaguest to the most telling. */
const SLOTS = 5

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** Number of visible glyphs in an emoji string ("🎒🔥" → 2, "🕵️‍♂️" → 1). */
function glyphCount(s: string): number {
  if (segmenter) return [...segmenter.segment(s)].length
  return Array.from(s.replace(/\uFE0F|\u200D|\u2640|\u2642/g, '')).length
}

export default function Emoji({ day }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('emoji', day)
  const game = useDailyGame('emoji', day, answer.id)
  const candidates = useMemo(() => heroCandidates(lang, pools.emoji), [lang])
  // Slots revealed before the latest guess: only the ones after it flip in (on first render all open slots do).
  const [revealFrom, setRevealFrom] = useState(0)

  const emoji = answer.emoji.slice(0, SLOTS)
  const total = emoji.length
  const revealed = game.solved ? total : Math.min(total, 1 + game.guesses.length)
  // Emoji the player had seen when the winning guess was made.
  const needed = Math.min(total, Math.max(1, game.guesses.length))

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('emoji', day - 1) : undefined

  const onGuess = (id: number) => {
    setRevealFrom(revealed)
    game.addGuess(id)
  }

  const rows: GuessRow[] = guessed.map((h) => {
    const label = L(h.name)
    const other = h.name[lang === 'ru' ? 'en' : 'ru']
    return {
      id: h.id,
      label,
      icon: h.images.icon,
      correct: h.id === answer.id,
      meta: other && other !== label ? other : undefined,
    }
  })

  // Share: one ■ per guess (no emoji — they would spoil the puzzle) + how many emoji were needed.
  const wrong = Math.max(0, game.guesses.length - 1)
  const marks = wrong <= 12 ? MARK_EMOJI.wrong.repeat(wrong) + MARK_EMOJI.correct : `${MARK_EMOJI.wrong}×${wrong} ${MARK_EMOJI.correct}`
  const shareExtra = `😶 ${lang === 'ru' ? 'открыто эмодзи' : 'emoji revealed'}: ${needed}/${total}`

  const rowStyle = game.solved ? ({ '--hero': heroRgb(answer.color) } as CSSProperties) : undefined

  return (
    <ModeShell
      mode="emoji"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">{lang === 'ru' ? 'Какого героя описывают эти эмодзи?' : 'Which hero do these emoji describe?'}</h1>
          <div className="dd-emoji-clue">
            <p className="dd-label dd-emoji-count">
              {lang === 'ru' ? 'Открыто' : 'Revealed'}{' '}
              <span className="dd-accent">
                {revealed} / {total}
              </span>
            </p>
            <ol
              className={`dd-emoji-row${game.solved ? ' is-solved' : ''}`}
              style={rowStyle}
              aria-label={lang === 'ru' ? 'Эмодзи-подсказки' : 'Emoji clues'}
            >
              {emoji.map((e, i) => {
                if (i >= revealed) {
                  return (
                    <li
                      key={`slot-${i}`}
                      className={`dd-tile dd-tile--empty dd-emoji-slot${i === revealed ? ' is-next' : ''}`}
                      aria-label={lang === 'ru' ? `Эмодзи ${i + 1}: скрыт` : `Emoji ${i + 1}: hidden`}
                    >
                      <span aria-hidden="true">?</span>
                    </li>
                  )
                }
                const fresh = i >= revealFrom
                return (
                  <li
                    key={`slot-${i}`}
                    className={`dd-tile dd-emoji-slot is-open${fresh ? ' is-revealing' : ''}${glyphCount(e) > 1 ? ' is-duo' : ''}`}
                    style={{ '--i': Math.max(0, i - revealFrom) } as CSSProperties}
                  >
                    <span className="dd-emoji-slot__glyph">{e}</span>
                  </li>
                )
              })}
            </ol>
            <p className="dd-muted dd-emoji-note">
              {revealed < total
                ? lang === 'ru'
                  ? 'Каждая попытка открывает новый эмодзи'
                  : 'Each guess reveals another emoji'
                : lang === 'ru'
                  ? 'Все эмодзи открыты'
                  : 'All emoji are revealed'}
            </p>
          </div>
        </>
      }
      help={<EmojiHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={onGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          mode="emoji"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={answer.images.card}
          background={answer.images.background}
          color={answer.color}
          answerCaption={answer.role ? L(answer.role) : undefined}
          shareRows={[marks]}
          shareExtra={shareExtra}
        >
          <div className="dd-emoji-win">
            <p className="dd-label">{lang === 'ru' ? 'Понадобилось эмодзи' : 'Emoji needed'}</p>
            <div className="dd-emoji-win__row" aria-hidden="true">
              {emoji.map((e, i) => (
                <span key={`win-${i}`} className={`dd-emoji-win__cell${i < needed ? ' is-used' : ''}`}>
                  {e}
                </span>
              ))}
            </div>
            <p className="dd-emoji-win__score">{neededText(needed, total, lang)}</p>
          </div>
        </WinPanel>
      )}

      <GuessList rows={rows} />
    </ModeShell>
  )
}

function neededText(needed: number, total: number, lang: Lang): string {
  if (needed <= 1) return lang === 'ru' ? 'Хватило первого же эмодзи!' : 'The very first emoji was enough!'
  if (needed >= total) return lang === 'ru' ? `Понадобились все ${total} эмодзи` : `All ${total} emoji were needed`
  return lang === 'ru' ? `Хватило ${needed} из ${total} эмодзи` : `Solved with ${needed} of ${total} emoji`
}

function EmojiHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Guess the Deadlock hero described by five emoji. A new puzzle every day at midnight Moscow time (UTC+3).</p>
        <ul>
          <li>At first only one emoji is shown — the vaguest hint.</li>
          <li>Each wrong guess reveals the next one. The emoji go from vague to telling: after 4 wrong guesses all five are open.</li>
          <li>Guesses are unlimited, but each hero can be named only once.</li>
        </ul>
        <h3>What the emoji mean</h3>
        <p>They hint at the hero's look, abilities, weapon, lore and personality. Some slots hold two emoji that work together.</p>
        <p>The fewer emoji you need, the better. Your share text has no spoilers — only the number of guesses and emoji revealed.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай героя Deadlock, которого описывают пять эмодзи. Новая загадка — каждый день в полночь по Москве (UTC+3).</p>
      <ul>
        <li>Сначала открыт только один эмодзи — самый размытый намёк.</li>
        <li>Каждая неверная попытка открывает следующий. Эмодзи идут от общих к самым узнаваемым: после 4 ошибок открыты все пять.</li>
        <li>Попыток сколько угодно, но каждого героя можно назвать только один раз.</li>
      </ul>
      <h3>Что значат эмодзи</h3>
      <p>Они намекают на внешность, умения, оружие, лор и характер героя. В некоторых ячейках два эмодзи, которые работают вместе.</p>
      <p>Чем меньше эмодзи понадобилось, тем лучше. В тексте «Поделиться» нет спойлеров — только число попыток и открытых эмодзи.</p>
    </>
  )
}

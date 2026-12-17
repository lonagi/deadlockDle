import '../styles/modes/quote.css'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Hero, Quote as HeroQuote, QuoteContext, QuoteLang } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { useVolume } from '../lib/volume'
import { VolumeControl } from '../components/VolumeControl'
import { answerHero, getHero, variant, puzzleSeed, type PuzzleSeed } from '../lib/schedule'
import { usableQuotes } from '../lib/pools'
import { useHeroQuotes } from '../lib/quotes'
import { heroCandidates } from '../lib/candidates'
import { asset } from '../lib/assets'
import { HERO_TYPE_LABEL } from '../lib/labels'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import { IconLock, IconPlay, IconQuote, IconStop, IconVoice } from '../components/icons'
import type { ModeProps } from './registry'

/** Guess count at which each clue unlocks. */
const HINT_AT = { type: 4, voice: 8 } as const

/** Share text: this many marks per row. */
const SHARE_ROW = 10

/** When the hero says the line (shown after solving). */
const CONTEXT_LABEL: Record<QuoteContext, Localized> = {
  featured: { ru: 'Фирменная фраза', en: 'Signature line' },
  select: { ru: 'При выборе героя', en: 'On hero select' },
  unselect: { ru: 'При отмене выбора', en: 'On hero unselect' },
  upgrade: { ru: 'При улучшении', en: 'On upgrade' },
  pregame: { ru: 'Перед матчем', en: 'Before the match' },
  postgame: { ru: 'После матча', en: 'After the match' },
  kill: { ru: 'При убийстве', en: 'On a kill' },
  killstreak: { ru: 'Серия убийств', en: 'On a kill streak' },
  respawn: { ru: 'При возрождении', en: 'On respawn' },
  situational: { ru: 'Ситуативная реплика', en: 'Situational line' },
}

const SPOKEN_LANG: Record<QuoteLang, Localized> = {
  en: { ru: 'английском', en: 'English' },
  ja: { ru: 'японском', en: 'Japanese' },
  es: { ru: 'испанском', en: 'Spanish' },
}

/**
 * Today's line: English lines without ability names that have a voice clip first (so the
 * "Voice" hint is available), then any such English line, then any usable line.
 */
function quoteOfDay(lines: readonly HeroQuote[], seed: PuzzleSeed): HeroQuote | undefined {
  const usable = usableQuotes(lines)
  const clean = usable.filter((q) => q.lang === 'en' && !q.abilityLeak)
  const voiced = clean.filter((q) => !!q.audio)
  // Never narrow the choice to one or two lines (Yamato has a single English voiced line).
  const list = voiced.length >= 3 ? voiced : clean.length ? clean : usable
  return list.length ? list[variant('quote', seed, 'line', list.length)] : undefined
}

export default function Quote({ day, round }: ModeProps) {
  // Remount on a new puzzle so hint/audio state never leaks into the next one.
  return <QuoteGame key={`${day}:${round}`} day={day} round={round} />
}

type HintKey = 'type' | 'voice'

/** Hero-grid glyph from the theme's icon set (mask icon, takes currentColor). */
const IconHeroType = ({ size = 20 }: { size?: number }) => (
  <span className="dd-icon dd-icon--grid" style={{ fontSize: size }} aria-hidden="true" />
)

function QuoteGame({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('quote', day, round)
  const game = useDailyGame('quote', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  const [hint, setHint] = useState<HintKey | null>(null)

  // All voice lines live in a separate file, loaded once.
  const heroQuotes = useHeroQuotes(answer.id)
  const quote = heroQuotes.quotes ? quoteOfDay(heroQuotes.quotes, seed) : undefined
  const audio = useLineAudio(quote?.audio)
  const yesterday = day > 0 ? answerHero('quote', day - 1) : undefined
  const typeLabel = HERO_TYPE_LABEL[answer.heroType]

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const otherLang: Lang = lang === 'ru' ? 'en' : 'ru'
  const rows: GuessRow[] = guessed.map((h) => {
    const label = L(h.name)
    const alt = h.name[otherLang]
    return { id: h.id, label, icon: h.images.icon, correct: h.id === answer.id, meta: alt && alt !== label ? alt : undefined }
  })

  const marks = guessed.map((h) => MARK_EMOJI[h.id === answer.id ? 'correct' : 'wrong'])
  const shareRows: string[] = []
  for (let i = 0; i < marks.length; i += SHARE_ROW) shareRows.push(marks.slice(i, i + SHARE_ROW).join(''))

  const hints = [
    { key: 'type' as const, at: HINT_AT.type, Icon: IconHeroType, label: { ru: 'Тип героя', en: 'Hero type' }, available: !!typeLabel },
    { key: 'voice' as const, at: HINT_AT.voice, Icon: IconVoice, label: { ru: 'Озвучка', en: 'Voice' }, available: !!quote?.audio },
  ].filter((h) => h.available)

  const toggleHint = (key: HintKey) => {
    const next = hint === key ? null : key
    setHint(next)
    // Start the voice line right away (inside the click, so autoplay policies allow it).
    if (next === 'voice') audio.play()
    else audio.stop()
  }

  const isEnglish = !quote || quote.lang === 'en'

  return (
    <ModeShell
      round={round}
      mode="quote"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h2 className="dd-h3">{lang === 'ru' ? 'Какой герой это говорит?' : 'Which hero says this?'}</h2>
          {quote ? (
            <figure className="dd-quote-clue">
              <IconQuote size={28} className="dd-quote-clue__mark" />
              <p className="dd-clue__quote dd-quote-clue__text" lang="en">
                {quote.text}
              </p>
              {isEnglish ? (
                lang === 'ru' && <figcaption className="dd-subtle dd-quote-clue__note">Реплика на английском, как в игре</figcaption>
              ) : (
                <figcaption className="dd-subtle dd-quote-clue__note">
                  {lang === 'ru' ? 'Перевод реплики на английский' : 'English translation of the line'}
                </figcaption>
              )}
            </figure>
          ) : heroQuotes.error ? (
            <p className="dd-muted">
              {lang === 'ru' ? 'Не удалось загрузить реплику.' : 'Could not load the line.'}{' '}
              <button type="button" className="dd-btn dd-btn--sm dd-btn--outline" onClick={heroQuotes.retry}>
                {lang === 'ru' ? 'Повторить' : 'Retry'}
              </button>
            </p>
          ) : (
            <p className="dd-muted dd-quote-loading">{lang === 'ru' ? 'Загрузка реплики…' : 'Loading the line…'}</p>
          )}
          {hints.length > 0 && (
            <div className="dd-hints">
              {hints.map((h) => {
                const left = h.at - game.guesses.length
                const unlocked = game.solved || left <= 0
                return (
                  <button
                    key={h.key}
                    type="button"
                    className={`dd-hint${unlocked ? ' is-unlocked' : ' is-locked'}`}
                    disabled={!unlocked}
                    aria-expanded={hint === h.key}
                    onClick={() => toggleHint(h.key)}
                  >
                    {unlocked ? <h.Icon size={20} /> : <IconLock size={18} />}
                    <span className="dd-hint__title">{L(h.label)}</span>
                    <span className="dd-hint__meta">
                      {unlocked ? (hint === h.key ? t('hide') : t('reveal')) : triesAfter(left, lang)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {hint === 'type' && typeLabel && (
            <div className="dd-hint-reveal dd-quote-hint">
              <span className="dd-label">{lang === 'ru' ? 'Тип героя' : 'Hero type'}</span>
              <p className="dd-quote-hint__value">{L(typeLabel)}</p>
            </div>
          )}
          {hint === 'voice' && quote?.audio && !game.solved && (
            <div className="dd-hint-reveal dd-quote-hint">
              <span className="dd-label">{lang === 'ru' ? 'Озвучка реплики' : 'Voice line'}</span>
              <LinePlayer audio={audio} />
            </div>
          )}
        </>
      }
      help={<QuoteHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={game.addGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          round={round}
          mode="quote"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={answer.images.card}
          background={answer.images.background}
          color={answer.color}
          answerCaption={answer.role ? L(answer.role) : undefined}
          shareRows={shareRows}
        >
          {quote && (
            <figure className="dd-quote-reveal">
              <span className="dd-label">{round > 0 ? (lang === 'ru' ? 'Реплика' : 'The line') : lang === 'ru' ? 'Реплика дня' : "Today's line"}</span>
              <p className="dd-clue__quote dd-quote-reveal__text" lang="en">
                {quote.text}
              </p>
              {quote.original && (
                <p className="dd-quote-reveal__original" lang={quote.lang}>
                  {quote.original}
                  <span className="dd-subtle">
                    {' '}
                    · {lang === 'ru' ? `в оригинале на ${SPOKEN_LANG[quote.lang].ru}` : `originally in ${SPOKEN_LANG[quote.lang].en}`}
                  </span>
                </p>
              )}
              <figcaption className="dd-quote-reveal__meta">
                {quote.context && <span className="dd-badge dd-badge--hero">{L(CONTEXT_LABEL[quote.context])}</span>}
                {typeLabel && <span className="dd-badge dd-badge--muted">{L(typeLabel)}</span>}
              </figcaption>
              {quote.audio && <LinePlayer audio={audio} />}
            </figure>
          )}
        </WinPanel>
      )}

      <GuessList rows={rows} />
    </ModeShell>
  )
}

interface LineAudio {
  playing: boolean
  /** 0…1 playback position. */
  progress: number
  failed: boolean
  play: () => void
  stop: () => void
  toggle: () => void
}

/**
 * One audio element per puzzle, created on first play and never put in the DOM
 * (so the file path — which contains the hero slug — is not visible in the markup).
 */
function useLineAudio(src: string | undefined): LineAudio {
  const ref = useRef<HTMLAudioElement | null>(null)
  const [volume] = useVolume()
  const volumeRef = useRef(volume)
  useEffect(() => {
    volumeRef.current = volume
    if (ref.current) ref.current.volume = volume
  }, [volume])
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(
    () => () => {
      ref.current?.pause()
      ref.current = null
    },
    [src],
  )

  const element = useCallback((): HTMLAudioElement | null => {
    if (!src) return null
    if (!ref.current) {
      const a = new Audio(asset(src))
      a.preload = 'auto'
      a.volume = volumeRef.current
      a.addEventListener('play', () => setPlaying(true))
      a.addEventListener('pause', () => setPlaying(false))
      a.addEventListener('ended', () => {
        setPlaying(false)
        setProgress(0)
      })
      a.addEventListener('timeupdate', () => setProgress(a.duration ? a.currentTime / a.duration : 0))
      a.addEventListener('error', () => {
        setFailed(true)
        setPlaying(false)
      })
      ref.current = a
    }
    return ref.current
  }, [src])

  const play = useCallback(() => {
    const a = element()
    if (!a) return
    setFailed(false)
    a.currentTime = 0
    setProgress(0)
    a.play().catch(() => setPlaying(false))
  }, [element])

  const stop = useCallback(() => {
    const a = ref.current
    if (!a) return
    a.pause()
    a.currentTime = 0
    setProgress(0)
  }, [])

  const toggle = useCallback(() => (playing ? stop() : play()), [playing, play, stop])

  return { playing, progress, failed, play, stop, toggle }
}

function LinePlayer({ audio }: { audio: LineAudio }) {
  const { t, lang } = useI18n()
  return (
    <div className={`dd-quote-player${audio.playing ? ' is-playing' : ''}`}>
      <button type="button" className="dd-btn dd-btn--outline dd-quote-player__btn" onClick={audio.toggle}>
        {audio.playing ? <IconStop size={16} /> : <IconPlay size={16} />}
        {audio.playing ? t('stop') : t('play')}
      </button>
      <div className="dd-progress dd-quote-player__track" aria-hidden="true">
        <div className="dd-progress__bar" style={{ '--dd-progress': audio.progress } as CSSProperties} />
      </div>
      <VolumeControl className="dd-quote-player__volume" />
      {audio.failed && (
        <p className="dd-subtle dd-quote-player__error" role="status">
          {lang === 'ru' ? 'Не удалось загрузить звук' : 'Could not load the audio'}
        </p>
      )}
    </div>
  )
}

function QuoteHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Guess which Deadlock hero says today's voice line. A new line every day at midnight Moscow time (UTC+3).</p>
        <p>Type any hero. Wrong guesses turn <b className="dd-c-wrong">red</b>, the right one turns <b className="dd-c-correct">green</b>. Guesses are unlimited, each hero once.</p>
        <p>Lines are quoted in English, exactly as heard in the game. Lines that say the hero's own name are never used.</p>
        <h3>Clues</h3>
        <ul>
          <li>After {HINT_AT.type} guesses — the <b>hero type</b> (Mystic, Marksman, Brawler, Support, Assassin).</li>
          <li>After {HINT_AT.voice} guesses — the <b>voice-over</b> of the line, when the game has a recording of it.</li>
        </ul>
        <p>Once solved, you can listen to the line and see when the hero says it.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай, какой герой Deadlock произносит реплику дня. Новая реплика — каждый день в полночь по Москве (UTC+3).</p>
      <p>Введи любого героя. Неверные попытки отмечаются <b className="dd-c-wrong">красным</b>, верная — <b className="dd-c-correct">зелёным</b>. Попыток сколько угодно, каждого героя можно назвать один раз.</p>
      <p>Реплики приводятся на английском — так, как они звучат в игре. Фразы, где герой называет своё имя, не используются.</p>
      <h3>Подсказки</h3>
      <ul>
        <li>После {HINT_AT.type} попыток — <b>тип героя</b> (Мистик, Стрелок, Боец, Поддержка, Убийца).</li>
        <li>После {HINT_AT.voice} попыток — <b>озвучка</b> реплики, если для неё есть запись из игры.</li>
      </ul>
      <p>После победы можно послушать реплику и узнать, когда герой её произносит.</p>
    </>
  )
}

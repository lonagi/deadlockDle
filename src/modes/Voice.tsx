import '../styles/modes/voice.css'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Hero, HeroType, Quote, QuoteContext } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, variant, puzzleSeed, type PuzzleSeed } from '../lib/schedule'
import { voiceQuotes } from '../lib/pools'
import { useHeroQuotes } from '../lib/quotes'
import { useVolume } from '../lib/volume'
import { heroCandidates } from '../lib/candidates'
import { asset } from '../lib/assets'
import { HERO_TYPE_LABEL } from '../lib/labels'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { GuessList } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import { IconLock, IconPlay, IconQuote, IconStop, IconVoice } from '../components/icons'
import type { ModeProps } from './registry'

/** Guess count at which each clue unlocks. */
const HINT_AT = { transcript: 4, type: 8 } as const

type HintKey = 'transcript' | 'type'

const DEFAULT_VOLUME = 0.8

/** Coloured icons for the "hero type" clue (docs/design.md §6.3). */
const TYPE_ICON: Record<HeroType, string> = {
  mystic: 'img/ui/cat-spirit.svg',
  marksman: 'img/ui/tag-headshots.svg',
  brawler: 'img/ui/tag-melee.svg',
  healer: 'img/ui/tag-healing.svg',
  assassin: 'img/ui/tag-damage.svg',
}

const CONTEXT_LABEL: Record<QuoteContext, Localized> = {
  featured: { ru: 'Фирменная реплика', en: 'Signature line' },
  select: { ru: 'Выбор героя', en: 'Hero select' },
  unselect: { ru: 'Отмена выбора', en: 'Hero unselect' },
  upgrade: { ru: 'Улучшение умения', en: 'Ability upgrade' },
  pregame: { ru: 'Перед матчем', en: 'Pre-game' },
  postgame: { ru: 'После матча', en: 'Post-game' },
  kill: { ru: 'Убийство', en: 'Kill' },
  killstreak: { ru: 'Серия убийств', en: 'Killstreak' },
  respawn: { ru: 'Возрождение', en: 'Respawn' },
  situational: { ru: 'Ситуативная реплика', en: 'Situational line' },
}

/** Equalizer bars per side of the play button: base height, period and phase (deterministic). */
const EQ_BARS = Array.from({ length: 16 }, (_, i) => ({
  h: Math.max(0.22, (0.38 + 0.62 * Math.abs(Math.sin(i * 1.37 + 0.6))) * (1 - i / 26)),
  d: 0.42 + ((i * 7) % 5) * 0.08,
  delay: -(((i * 11) % 9) * 0.09),
}))

/**
 * Today's clip. English lines only when possible (Japanese / Spanish audio would give away
 * Yamato / Ivy), and preferably lines that don't name one of the hero's abilities.
 */
function pickClip(lines: readonly Quote[], seed: PuzzleSeed, preferLocal: boolean): Quote | undefined {
  const all = voiceQuotes(lines)
  const en = all.filter((q) => q.lang === 'en')
  const clean = en.filter((q) => !q.abilityLeak)
  // Prefer clips without ability names, but never narrow the choice to just one or two lines.
  let pool = clean.length >= 3 ? clean : en.length ? en : all
  // The daily puzzle plays a self-hosted clip when there are enough of them (no dependency on the
  // wiki CDN for the puzzle everyone plays); extra rounds use every recorded line.
  if (preferLocal) {
    const local = pool.filter((q) => !!q.audio && !/^https?:/.test(q.audio))
    if (local.length >= 3) pool = local
  }
  return pool.length ? pool[variant('voice', seed, 'clip', pool.length)] : undefined
}

const clampVolume = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_VOLUME)

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Neutral OS media-controls title, so no file name / hero shows up in the media notification. */
function setMediaTitle(title: string | null) {
  try {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = title && typeof MediaMetadata !== 'undefined' ? new MediaMetadata({ title, artist: 'deadlockDle' }) : null
  } catch {
    /* unsupported */
  }
}

type ClipStatus = 'idle' | 'loading' | 'playing' | 'error'

interface ClipPlayer {
  status: ClipStatus
  /** Playing or waiting for data. */
  active: boolean
  time: number
  duration: number
  play: () => void
  stop: () => void
}

/** One HTMLAudioElement per clip, kept out of the DOM (no "copy audio address" for the hero slug). */
function useClipPlayer(src: string, volume: number): ClipPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const volumeRef = useRef(volume)
  const [status, setStatus] = useState<ClipStatus>('idle')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (!src) return
    const a = new Audio()
    a.preload = 'none'
    a.src = src
    a.volume = volumeRef.current
    audioRef.current = a

    let raf = 0
    const stopTick = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const tick = () => {
      setTime(a.currentTime)
      raf = requestAnimationFrame(tick)
    }
    const onPlaying = () => {
      setStatus('playing')
      stopTick()
      raf = requestAnimationFrame(tick)
    }
    const onWaiting = () => {
      if (!a.paused) setStatus('loading')
    }
    const onPause = () => {
      stopTick()
      setTime(a.currentTime)
      setStatus((s) => (s === 'error' ? s : 'idle'))
    }
    const onEnded = () => {
      stopTick()
      a.currentTime = 0
      setTime(0)
      setStatus('idle')
    }
    const onMeta = () => setDuration(Number.isFinite(a.duration) ? a.duration : 0)
    const onError = () => {
      stopTick()
      setStatus('error')
    }

    a.addEventListener('playing', onPlaying)
    a.addEventListener('waiting', onWaiting)
    a.addEventListener('pause', onPause)
    a.addEventListener('ended', onEnded)
    a.addEventListener('loadedmetadata', onMeta)
    a.addEventListener('durationchange', onMeta)
    a.addEventListener('error', onError)
    return () => {
      stopTick()
      a.removeEventListener('playing', onPlaying)
      a.removeEventListener('waiting', onWaiting)
      a.removeEventListener('pause', onPause)
      a.removeEventListener('ended', onEnded)
      a.removeEventListener('loadedmetadata', onMeta)
      a.removeEventListener('durationchange', onMeta)
      a.removeEventListener('error', onError)
      a.pause()
      a.removeAttribute('src')
      a.load()
      if (audioRef.current === a) audioRef.current = null
      setMediaTitle(null)
    }
  }, [src])

  useEffect(() => {
    volumeRef.current = volume
    if (audioRef.current) audioRef.current.volume = volume
  }, [volume])

  const play = useCallback(() => {
    const a = audioRef.current
    if (!a) return
    if (a.error) a.load()
    a.preload = 'auto'
    a.currentTime = 0
    setTime(0)
    setStatus('loading')
    a.play().catch((err: unknown) => {
      // AbortError = stopped before it started (stop button, unmount): not a failure.
      if (err instanceof DOMException && err.name === 'AbortError') return
      setStatus('error')
    })
  }, [])

  const stop = useCallback(() => {
    const a = audioRef.current
    if (!a || (a.paused && !a.currentTime)) return
    a.pause()
    a.currentTime = 0
    setTime(0)
  }, [])

  return { status, active: status === 'playing' || status === 'loading', time, duration, play, stop }
}

export default function Voice({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('voice', day, round)
  const game = useDailyGame('voice', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  const [hint, setHint] = useState<null | HintKey>(null)
  const [volume, setSharedVolume] = useVolume()
  const lastAudible = useRef(volume > 0 ? volume : DEFAULT_VOLUME)

  // All voice lines live in a separate file, loaded once.
  const heroQuotes = useHeroQuotes(answer.id)
  const clip = heroQuotes.quotes ? pickClip(heroQuotes.quotes, seed, round === 0) : undefined
  const player = useClipPlayer(clip?.audio ? asset(clip.audio) : '', volume)
  const { stop } = player

  // Stop the clip when the puzzle gets solved (the win panel has its own replay button).
  useEffect(() => {
    stop()
  }, [game.solved, stop])

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('voice', day - 1) : undefined

  const plays = typeof game.state.extra.plays === 'number' ? game.state.extra.plays : 0
  const usedHints = Array.isArray(game.state.extra.hints) ? (game.state.extra.hints as string[]) : []

  const changeVolume = (v: number) => {
    const next = clampVolume(v)
    if (next > 0) lastAudible.current = next
    setSharedVolume(next)
  }

  const togglePlay = () => {
    if (player.active) {
      player.stop()
      return
    }
    setMediaTitle(lang === 'ru' ? 'Чей это голос?' : 'Whose voice is this?')
    player.play()
    if (!game.solved) game.setExtra({ plays: plays + 1 })
  }

  const toggleHint = (key: HintKey) => {
    const opening = hint !== key
    setHint(opening ? key : null)
    if (opening && !game.solved && !usedHints.includes(key)) game.setExtra({ hints: [...usedHints, key] })
  }

  const marks = guessed.map((g) => MARK_EMOJI[g.id === answer.id ? 'correct' : 'wrong'])
  const shareRows: string[] = []
  for (let i = 0; i < marks.length; i += 8) shareRows.push(marks.slice(i, i + 8).join(''))
  const shareExtra = [
    lang === 'ru' ? `🔊 Прослушиваний: ${plays}` : `🔊 Listens: ${plays}`,
    usedHints.length
      ? lang === 'ru'
        ? `💡 Подсказок: ${usedHints.length}`
        : `💡 Clues: ${usedHints.length}`
      : lang === 'ru'
        ? '💡 Без подсказок'
        : '💡 No clues',
  ].join(' · ')

  const hints = [
    {
      key: 'transcript' as const,
      at: HINT_AT.transcript,
      icon: <IconQuote size={20} />,
      label: { ru: 'Текст реплики', en: 'Transcript' },
    },
    {
      key: 'type' as const,
      at: HINT_AT.type,
      icon: <span className="dd-icon" style={{ '--icon': `url(${asset('img/ui/hero-grid.svg')})` } as CSSProperties} aria-hidden="true" />,
      label: { ru: 'Тип героя', en: 'Hero type' },
    },
  ]

  const typeLabel = HERO_TYPE_LABEL[answer.heroType]

  return (
    <ModeShell
      round={round}
      mode="voice"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h2 className="dd-h3">{lang === 'ru' ? 'Чей это голос?' : 'Whose voice is this?'}</h2>
          <p className="dd-muted">
            {lang === 'ru' ? 'Послушайте реплику и угадайте героя Deadlock.' : 'Play the voice line and guess the Deadlock hero.'}
          </p>

          {clip ? (
            <VoicePlayer
              lang={lang}
              player={player}
              volume={volume}
              playLabel={t('play')}
              stopLabel={t('stop')}
              onToggle={togglePlay}
              onVolume={changeVolume}
              onMute={() => changeVolume(volume > 0 ? 0 : lastAudible.current)}
            />
          ) : !heroQuotes.quotes && !heroQuotes.error ? (
            <p className="dd-subtle">{lang === 'ru' ? 'Загрузка реплики…' : 'Loading the voice line…'}</p>
          ) : heroQuotes.error ? (
            <p className="dd-subtle">
              {lang === 'ru' ? 'Не удалось загрузить реплику.' : 'Could not load the voice line.'}{' '}
              <button type="button" className="dd-btn dd-btn--sm dd-btn--outline" onClick={heroQuotes.retry}>
                {lang === 'ru' ? 'Повторить' : 'Retry'}
              </button>
            </p>
          ) : (
            <p className="dd-subtle">{lang === 'ru' ? 'Реплика недоступна.' : 'Voice line unavailable.'}</p>
          )}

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
                  {unlocked ? h.icon : <IconLock size={18} />}
                  <span className="dd-hint__title">{L(h.label)}</span>
                  <span className="dd-hint__meta">
                    {unlocked ? (hint === h.key ? t('hide') : t('reveal')) : triesAfter(left, lang)}
                  </span>
                </button>
              )
            })}
          </div>

          {hint === 'transcript' && clip && (
            <div className="dd-hint-reveal">
              <p className="dd-clue__quote" lang="en">
                {clip.text}
              </p>
              {lang === 'ru' && <p className="dd-voice-note dd-subtle">Расшифровка на английском, как в игре.</p>}
            </div>
          )}
          {hint === 'type' && (
            <div className="dd-hint-reveal">
              <span className="dd-voice-type">
                <img src={asset(TYPE_ICON[answer.heroType])} alt="" />
                <span className="dd-voice-type__name">{typeLabel ? L(typeLabel) : answer.heroType}</span>
              </span>
            </div>
          )}
        </>
      }
      help={<VoiceHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={game.addGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          round={round}
          mode="voice"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={answer.images.card}
          background={answer.images.background}
          color={answer.color}
          answerCaption={answer.role ? L(answer.role) : undefined}
          shareRows={shareRows}
          shareExtra={shareExtra}
        >
          {clip && (
            <div className="dd-voice-win">
              {clip.context && <span className="dd-label">{L(CONTEXT_LABEL[clip.context])}</span>}
              <p className="dd-clue__quote" lang="en">
                {clip.text}
              </p>
              {clip.original && (
                <p className="dd-voice-original" lang={clip.lang}>
                  {clip.original}
                </p>
              )}
              <button type="button" className="dd-btn dd-btn--outline" onClick={togglePlay} aria-pressed={player.active}>
                {player.active ? <IconStop size={18} /> : <IconPlay size={18} />}
                {player.active ? t('stop') : lang === 'ru' ? 'Прослушать ещё раз' : 'Play again'}
              </button>
            </div>
          )}
        </WinPanel>
      )}

      <GuessList
        rows={guessed.map((g) => {
          const label = L(g.name)
          const other = g.name[lang === 'ru' ? 'en' : 'ru']
          return { id: g.id, label, icon: g.images.icon, correct: g.id === answer.id, meta: other && other !== label ? other : undefined }
        })}
      />
    </ModeShell>
  )
}

interface VoicePlayerProps {
  lang: Lang
  player: ClipPlayer
  volume: number
  playLabel: string
  stopLabel: string
  onToggle: () => void
  onVolume: (v: number) => void
  onMute: () => void
}

function VoicePlayer({ lang, player, volume, playLabel, stopLabel, onToggle, onVolume, onMute }: VoicePlayerProps) {
  const { status, active, time, duration } = player
  const progress = duration > 0 ? Math.min(1, time / duration) : 0
  const muted = volume === 0
  const caption =
    status === 'loading'
      ? lang === 'ru'
        ? 'Загрузка…'
        : 'Loading…'
      : status === 'playing'
        ? lang === 'ru'
          ? 'Воспроизведение'
          : 'Playing'
        : lang === 'ru'
          ? 'Нажмите, чтобы слушать'
          : 'Press to listen'

  const bars = (side: 'left' | 'right') => (
    <div className={`dd-voice-eq dd-voice-eq--${side}`} aria-hidden="true">
      {EQ_BARS.map((b, i) => (
        <span
          key={i}
          className="dd-voice-eq__bar"
          style={{ '--h': b.h.toFixed(3), '--d': `${b.d.toFixed(2)}s`, '--delay': `${b.delay.toFixed(2)}s` } as CSSProperties}
        />
      ))}
    </div>
  )

  return (
    <div className={`dd-voice-player is-${status}`}>
      <div className="dd-voice-stage">
        {bars('left')}
        <button
          type="button"
          className="dd-btn dd-btn--primary dd-voice-play"
          onClick={onToggle}
          aria-label={active ? stopLabel : playLabel}
          title={active ? stopLabel : playLabel}
        >
          {active ? <IconStop size={30} /> : <IconPlay size={34} className="dd-voice-play__tri" />}
        </button>
        {bars('right')}
      </div>

      <p className="dd-label dd-voice-caption">{caption}</p>

      <div className="dd-voice-track">
        <span className="dd-voice-time">{formatTime(time)}</span>
        <div
          className="dd-progress dd-voice-progress"
          role="progressbar"
          aria-label={lang === 'ru' ? 'Ход воспроизведения' : 'Playback progress'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="dd-progress__bar" style={{ '--dd-progress': progress } as CSSProperties} />
        </div>
        <span className="dd-voice-time">{duration > 0 ? formatTime(duration) : '–:––'}</span>
      </div>

      <div className="dd-voice-volume">
        <button
          type="button"
          className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm"
          onClick={onMute}
          aria-pressed={muted}
          aria-label={lang === 'ru' ? (muted ? 'Включить звук' : 'Выключить звук') : muted ? 'Unmute' : 'Mute'}
          title={lang === 'ru' ? (muted ? 'Включить звук' : 'Выключить звук') : muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <IconMuted size={18} /> : <IconVoice size={18} />}
        </button>
        <input
          type="range"
          className="dd-voice-range"
          min={0}
          max={100}
          step={5}
          value={Math.round(volume * 100)}
          onChange={(e) => onVolume(Number(e.target.value) / 100)}
          aria-label={lang === 'ru' ? 'Громкость' : 'Volume'}
          aria-valuetext={`${Math.round(volume * 100)}%`}
          style={{ '--val': `${Math.round(volume * 100)}%` } as CSSProperties}
        />
      </div>

      {status === 'error' && (
        <p className="dd-voice-error" role="alert">
          {lang === 'ru' ? 'Не удалось воспроизвести реплику. Попробуйте ещё раз.' : 'Could not play the voice line. Please try again.'}
        </p>
      )}
    </div>
  )
}

function IconMuted({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </svg>
  )
}

function VoiceHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Listen to a voice line from Valve's Deadlock and guess which hero says it. A new line every day at midnight Moscow time (UTC+3).</p>
        <ul>
          <li>Press the big <b>play</b> button to hear the line — replay it as often as you like. The volume slider is next to it.</li>
          <li>Type any hero to guess. Guesses are unlimited; each hero can be tried once.</li>
          <li><b className="dd-c-wrong">Red</b> — wrong hero, <b className="dd-c-correct">green</b> — that's the one.</li>
        </ul>
        <h3>Clues</h3>
        <p>
          After {HINT_AT.transcript} guesses you can read the <b>transcript</b> of the line, after {HINT_AT.type} — the <b>hero type</b>{' '}
          (Mystic, Marksman, Brawler, Support, Assassin).
        </p>
        <p className="dd-subtle">The share text shows your guesses, how many times you listened and how many clues you opened.</p>
      </>
    )
  }
  return (
    <>
      <p>Послушай реплику героя из Deadlock от Valve и угадай, кто её произносит. Новая реплика — каждый день в полночь по Москве (UTC+3).</p>
      <ul>
        <li>Нажми большую кнопку <b>воспроизведения</b>, чтобы услышать реплику, — слушать можно сколько угодно раз. Рядом есть регулятор громкости.</li>
        <li>Введи любого героя, чтобы сделать попытку. Попытки не ограничены, каждого героя можно назвать один раз.</li>
        <li><b className="dd-c-wrong">Красный</b> — не тот герой, <b className="dd-c-correct">зелёный</b> — угадал.</li>
      </ul>
      <h3>Подсказки</h3>
      <p>
        После {HINT_AT.transcript} попыток открывается <b>текст реплики</b> (на английском, как в игре), после {HINT_AT.type} —{' '}
        <b>тип героя</b> (Мистик, Стрелок, Боец, Поддержка, Убийца).
      </p>
      <p className="dd-subtle">В тексте «Поделиться» видно число попыток, прослушиваний и открытых подсказок.</p>
    </>
  )
}

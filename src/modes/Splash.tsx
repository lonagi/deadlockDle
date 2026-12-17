import '../styles/modes/splash.css'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Hero, HeroImages } from '../data/types'
import { useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { keys, readJSON, writeJSON } from '../lib/storage'
import { answerHero, getHero, variant, puzzleSeed, type PuzzleSeed } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { pickFocus, type Focus } from '../lib/artFocus'
import { ModeShell } from '../components/ModeShell'
import { ChallengeBadges, ChallengeGate, type Challenge, type ChallengeValues } from '../components/ChallengeGate'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

type ArtKind = 'card' | 'critical' | 'gloat'

const KINDS: readonly ArtKind[] = ['card', 'critical', 'gloat']

const KIND_LABEL: Record<ArtKind, Localized> = {
  card: { ru: 'Обычный портрет', en: 'Normal' },
  critical: { ru: 'Раненый', en: 'Hurt' },
  gloat: { ru: 'Торжествующий', en: 'Gloating' },
}

/** Chosen before the puzzle starts (the art is never seen before that), then locked for the day. */
const CHALLENGES: readonly Challenge[] = [
  {
    key: 'bw',
    icon: 'grayscale',
    emoji: '⚫',
    name: { ru: 'Чёрно-белое', en: 'Grayscale' },
    description: { ru: 'Портрет остаётся без цвета до самой победы.', en: 'The portrait stays colourless until you win.' },
    defaultOn: false,
  },
]

/** Zoom by number of wrong guesses (the last value repeats). */
const ZOOM_STEPS = [4.2, 3.6, 3.1, 2.7, 2.35, 2.05, 1.8, 1.55, 1.35, 1.15, 1] as const

const zoomAt = (wrong: number): number => ZOOM_STEPS[Math.min(wrong, ZOOM_STEPS.length - 1)]


/** Candidate focus points for the day (all from variant()); the first one that isn't mostly transparent wins. */
const FOCUS_CANDIDATES = 12
/** Share of opaque pixels the first (most zoomed-in) view must have. */
const MIN_COVERAGE = 0.65

function focusCandidates(seed: PuzzleSeed): Focus[] {
  return Array.from({ length: FOCUS_CANDIDATES }, (_, i) => ({
    x: 30 + variant('splash', seed, `focus-x-${i}`, 41), // 30..70 %
    y: 18 + variant('splash', seed, `focus-y-${i}`, 38), // 18..55 %
  }))
}

interface LoadedArt {
  src: string
  /** blob: URL, so the hero slug from the file path never shows up in the DOM. */
  url: string
  focus: Focus
}

async function loadArt(src: string, candidates: Focus[]): Promise<Omit<LoadedArt, 'src'>> {
  const res = await fetch(src)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const blob = await res.blob()
  let focus = candidates[0]
  try {
    // Never keep the player waiting on the analysis: after 2.5 s use the first candidate.
    focus = await Promise.race([
      pickFocus(blob, candidates, ZOOM_STEPS[0], MIN_COVERAGE),
      new Promise<Focus>((resolve) => window.setTimeout(() => resolve(candidates[0]), 2500)),
    ])
  } catch {
    /* keep the first candidate */
  }
  return { url: URL.createObjectURL(blob), focus }
}

/** Loads the art; `src` is null until the puzzle starts, so nothing is fetched before that. */
function useArt(src: string | null, candidates: Focus[]): LoadedArt | null {
  const [art, setArt] = useState<LoadedArt | null>(null)
  useEffect(() => {
    if (!src) return
    let cancelled = false
    let url: string | null = null
    loadArt(src, candidates).then(
      (res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.url)
          return
        }
        url = res.url
        setArt({ src, ...res })
      },
      () => {
        // Network/decoding problem: fall back to the plain URL (rare; it contains the slug).
        if (!cancelled) setArt({ src, url: src, focus: candidates[0] })
      },
    )
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [src, candidates])
  return src && art && art.src === src ? art : null
}

const formatZoom = (z: number, lang: Lang) =>
  `×${z.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 2 })}`


export default function Splash({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('splash', day, round)
  const game = useDailyGame('splash', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  const focusList = useMemo(() => focusCandidates(seed), [seed])
  const [missTick, setMissTick] = useState(0)
  const [justSolved, setJustSolved] = useState(false)

  // Challenges are picked on a start card before the art is shown. Older saves (guesses made
  // before the start card existed) count as started with whatever was saved.
  // Every puzzle (daily and extra rounds) starts with the start card, pre-filled with the
  // challenges picked last time, so they can be changed before the art is seen.
  const started = game.solved || game.guesses.length > 0 || game.state.extra.started === true
  const challenges: ChallengeValues = { bw: game.state.extra.bw === true }
  const focusInput = useRef(false)

  const kinds = KINDS.filter((k) => !!answer.images[k])
  const kind: ArtKind = kinds.length ? kinds[variant('splash', seed, 'kind', kinds.length)] : 'card'
  const artPath = answer.images[kind] ?? answer.images.card
  const art = useArt(started ? asset(artPath) : null, focusList)

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('splash', day - 1) : undefined

  const wrong = game.guesses.length - (game.solved ? 1 : 0)
  const zoom = game.solved ? 1 : zoomAt(wrong)
  const progress = (ZOOM_STEPS[0] - zoom) / (ZOOM_STEPS[0] - 1)

  const showGray = challenges.bw && !game.solved

  const onGuess = (id: number) => {
    const correct = game.addGuess(id)
    if (correct) setJustSolved(true)
    else setMissTick((n) => n + 1)
  }

  const start = (chosen: ChallengeValues) => {
    focusInput.current = true
    game.setExtra({ ...chosen, started: true })
    writeJSON(keys.lastChallenges('splash'), chosen)
  }

  // After Start, desktop players can type right away (the Start button is gone). Touch devices
  // keep the focus off the input so the on-screen keyboard doesn't cover the art.
  useEffect(() => {
    if (!started || !focusInput.current) return
    focusInput.current = false
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      document.querySelector<HTMLInputElement>('.dd-mode .dd-search input')?.focus({ preventScroll: true })
    }
  }, [started])

  const rows: GuessRow[] = guessed.map((g, i) => ({
    id: g.id,
    label: L(g.name),
    icon: g.images.icon,
    correct: g.id === answer.id,
    meta: formatZoom(zoomAt(i), lang),
  }))

  const marks = guessed.map((g) => (g.id === answer.id ? MARK_EMOJI.correct : MARK_EMOJI.wrong))
  const shareRows: string[] = []
  for (let i = 0; i < marks.length; i += 10) shareRows.push(marks.slice(i, i + 10).join(''))
  // The challenge was chosen before the art was seen, so it is claimed in the share text.
  // Only challenges picked on the start card count: older saves may have switched them on
  // after the art was already visible.
  const claimed = game.state.extra.started === true
  const chosen = claimed ? CHALLENGES.filter((c) => challenges[c.key]) : []
  const shareExtra = chosen.length
    ? `${lang === 'ru' ? 'Испытания' : 'Challenges'}: ${chosen.map((c) => `${c.emoji} ${L(c.name)}`).join(' · ')}`
    : undefined

  const frameLabel = game.solved
    ? `${L(answer.name)} — ${L(KIND_LABEL[kind])}`
    : lang === 'ru'
      ? 'Фрагмент портрета героя'
      : "Fragment of a hero's portrait"

  const frameStyle = {
    '--dd-splash-zoom': zoom,
    '--dd-splash-fx': `${art?.focus.x ?? 50}%`,
    '--dd-splash-fy': `${art?.focus.y ?? 50}%`,
    ...(game.solved ? { '--hero': heroRgb(answer.color) } : {}),
  } as CSSProperties

  const frameClass = [
    'dd-splash-frame',
    art ? '' : 'is-loading',
    showGray ? 'is-bw' : '',
    game.solved ? 'is-solved' : '',
    justSolved ? 'is-revealing' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <ModeShell
      round={round}
      mode="splash"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h2 className="dd-h3">{lang === 'ru' ? 'Чей это портрет?' : 'Whose portrait is this?'}</h2>
          <p className="dd-muted">
            {lang === 'ru'
              ? 'Каждая неверная попытка отдаляет изображение.'
              : 'Every wrong guess zooms the picture out.'}
          </p>

          {!started ? (
            <ChallengeGate challenges={CHALLENGES} initial={readJSON<ChallengeValues | null>(keys.lastChallenges('splash'), null) ?? challenges} onStart={start} />
          ) : (
            <>
              <div className={frameClass} style={frameStyle} role="img" aria-label={frameLabel}>
                {art && <div className="dd-splash-frame__art" style={{ backgroundImage: `url(${art.url})` }} aria-hidden="true" />}
                {missTick > 0 && <span key={missTick} className="dd-splash-frame__miss" aria-hidden="true" />}
                <span className="dd-splash-frame__corner dd-splash-frame__corner--tl" aria-hidden="true" />
                <span className="dd-splash-frame__corner dd-splash-frame__corner--tr" aria-hidden="true" />
                <span className="dd-splash-frame__corner dd-splash-frame__corner--bl" aria-hidden="true" />
                <span className="dd-splash-frame__corner dd-splash-frame__corner--br" aria-hidden="true" />
              </div>

              <div className="dd-splash-zoom">
                <div className="dd-splash-zoom__row">
                  <span className="dd-label">{lang === 'ru' ? 'Приближение' : 'Zoom'}</span>
                  <span className="dd-splash-zoom__value" aria-live="polite">
                    {formatZoom(zoom, lang)}
                  </span>
                </div>
                <div className="dd-progress" style={{ '--dd-progress': progress } as CSSProperties} aria-hidden="true">
                  <div className="dd-progress__bar" />
                </div>
              </div>

              {game.solved ? (
                <span className="dd-badge dd-badge--hero" style={{ '--hero': heroRgb(answer.color) } as CSSProperties}>
                  {L(KIND_LABEL[kind])}
                </span>
              ) : (
                <ChallengeBadges challenges={CHALLENGES} values={challenges} locked />
              )}
            </>
          )}
        </>
      }
      help={<SplashHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {started && !game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={onGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          round={round}
          mode="splash"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={artPath}
          background={answer.images.background}
          color={answer.color}
          answerCaption={L(KIND_LABEL[kind])}
          shareRows={shareRows}
          shareExtra={shareExtra}
        >
          <ChallengeBadges challenges={CHALLENGES} values={claimed ? challenges : {}} showNone className="dd-splash-win__challenges" />
          <PortraitGallery images={answer.images} name={L(answer.name)} active={kind} lang={lang} />
        </WinPanel>
      )}

      <GuessList rows={rows} />
    </ModeShell>
  )
}

function PortraitGallery({ images, name, active, lang }: { images: HeroImages; name: string; active: ArtKind; lang: Lang }) {
  const list = KINDS.filter((k) => !!images[k])
  if (list.length < 2) return null
  return (
    <figure className="dd-splash-gallery">
      <figcaption className="dd-label">{lang === 'ru' ? 'Все портреты героя' : "All of the hero's portraits"}</figcaption>
      <ul className="dd-splash-gallery__list">
        {list.map((k) => (
          <li key={k} className={`dd-splash-gallery__item${k === active ? ' is-active' : ''}`}>
            <img src={asset(images[k])} alt={`${name} — ${KIND_LABEL[k][lang]}`} loading="lazy" />
            <span>{KIND_LABEL[k][lang]}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

function SplashHelp({ lang }: { lang: Lang }) {
  const steps = ZOOM_STEPS.length - 1
  if (lang === 'en') {
    return (
      <>
        <p>Guess the Deadlock hero from a close-up of their portrait. A new puzzle every day at midnight Moscow time (UTC+3).</p>
        <ul>
          <li>At first you only see a small piece of the portrait at {formatZoom(ZOOM_STEPS[0], 'en')} zoom.</li>
          <li>Every wrong guess zooms the picture out; after {steps} misses the whole portrait is visible.</li>
          <li>The portrait can be the hero's <b>normal</b>, <b>hurt</b> or <b>gloating</b> picture from the game.</li>
          <li>Guesses are unlimited; each hero can be named once.</li>
        </ul>
        <h3>Challenge</h3>
        <p>
          Before the puzzle starts you can turn on <b>Grayscale</b>: the portrait stays colourless until you win. The choice is
          made before you see the art and is locked for the day; it is shown with your result and added to the share text.
        </p>
      </>
    )
  }
  return (
    <>
      <p>Угадай героя Deadlock по приближенному фрагменту его портрета. Новая загадка — каждый день в полночь по Москве (UTC+3).</p>
      <ul>
        <li>Сначала виден лишь небольшой кусочек портрета (приближение {formatZoom(ZOOM_STEPS[0], 'ru')}).</li>
        <li>Каждая неверная попытка отдаляет изображение; после {steps} промахов виден весь портрет.</li>
        <li>Портрет может быть <b>обычным</b>, <b>раненым</b> или <b>торжествующим</b> — как в игре.</li>
        <li>Попытки не ограничены, каждого героя можно назвать один раз.</li>
      </ul>
      <h3>Испытание</h3>
      <p>
        Перед началом можно включить испытание <b>«Чёрно-белое»</b>: портрет останется без цвета до самой победы. Выбор
        делается до того, как ты увидишь арт, и фиксируется на весь день — он показывается в итоге и попадает в текст
        «Поделиться».
      </p>
    </>
  )
}

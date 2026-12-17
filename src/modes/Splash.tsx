import '../styles/modes/splash.css'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Hero, HeroImages } from '../data/types'
import { useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, pools, variant } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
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

/** Zoom by number of wrong guesses (the last value repeats). */
const ZOOM_STEPS = [4.2, 3.6, 3.1, 2.7, 2.35, 2.05, 1.8, 1.55, 1.35, 1.15, 1] as const

const zoomAt = (wrong: number): number => ZOOM_STEPS[Math.min(wrong, ZOOM_STEPS.length - 1)]

/** Focus point of the zoom, in percent of the image. */
interface Focus {
  x: number
  y: number
}

/** Candidate focus points for the day (all from variant()); the first one that isn't mostly transparent wins. */
const FOCUS_CANDIDATES = 12
/** Share of opaque pixels the first (most zoomed-in) view must have. */
const MIN_COVERAGE = 0.65

function focusCandidates(day: number): Focus[] {
  return Array.from({ length: FOCUS_CANDIDATES }, (_, i) => ({
    x: 30 + variant('splash', day, `focus-x-${i}`, 41), // 30..70 %
    y: 18 + variant('splash', day, `focus-y-${i}`, 38), // 18..55 %
  }))
}

/** Share of opaque pixels inside the window that is visible at zoom `s` around focus `f`. */
function coverage(rgba: Uint8ClampedArray, w: number, h: number, f: Focus, s: number): number {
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
async function pickFocus(blob: Blob, candidates: Focus[]): Promise<Focus> {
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
    const cov = coverage(data, w, h, f, ZOOM_STEPS[0])
    if (cov >= MIN_COVERAGE) return f
    if (cov > bestCov) {
      bestCov = cov
      best = f
    }
  }
  return best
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
      pickFocus(blob, candidates),
      new Promise<Focus>((resolve) => window.setTimeout(() => resolve(candidates[0]), 2500)),
    ])
  } catch {
    /* keep the first candidate */
  }
  return { url: URL.createObjectURL(blob), focus }
}

function useArt(src: string, candidates: Focus[]): LoadedArt | null {
  const [art, setArt] = useState<LoadedArt | null>(null)
  useEffect(() => {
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
  return art && art.src === src ? art : null
}

const formatZoom = (z: number, lang: Lang) =>
  `×${z.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 2 })}`

const BW_SHARE: Localized = { ru: '⬛⬜ Чёрно-белое', en: '⬛⬜ Grayscale' }

export default function Splash({ day }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('splash', day)
  const game = useDailyGame('splash', day, answer.id)
  const candidates = useMemo(() => heroCandidates(lang, pools.splash), [lang])
  const focusList = useMemo(() => focusCandidates(day), [day])
  const [missTick, setMissTick] = useState(0)
  const [justSolved, setJustSolved] = useState(false)

  const kinds = KINDS.filter((k) => !!answer.images[k])
  const kind: ArtKind = kinds.length ? kinds[variant('splash', day, 'kind', kinds.length)] : 'card'
  const artPath = answer.images[kind] ?? answer.images.card
  const art = useArt(asset(artPath), focusList)

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('splash', day - 1) : undefined

  const wrong = game.guesses.length - (game.solved ? 1 : 0)
  const zoom = game.solved ? 1 : zoomAt(wrong)
  const progress = (ZOOM_STEPS[0] - zoom) / (ZOOM_STEPS[0] - 1)

  const bw = game.state.extra.bw === true
  /** Set once a guess was made (or the art was seen) in colour. */
  const bwBroken = game.state.extra.bwBroken === true
  const bwChallenge = game.solved && bw && !bwBroken
  const showGray = bw && !game.solved

  const onGuess = (id: number) => {
    const correct = game.addGuess(id)
    if (!bw) game.setExtra({ bwBroken: true })
    if (correct) setJustSolved(true)
    else setMissTick((n) => n + 1)
  }

  const toggleBw = () => {
    const next = !bw
    game.setExtra(next || game.guesses.length === 0 ? { bw: next } : { bw: next, bwBroken: true })
  }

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
      mode="splash"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">{lang === 'ru' ? 'Чей это портрет?' : 'Whose portrait is this?'}</h1>
          <p className="dd-muted">
            {lang === 'ru'
              ? 'Каждая неверная попытка отдаляет изображение.'
              : 'Every wrong guess zooms the picture out.'}
          </p>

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
            <button
              type="button"
              role="switch"
              aria-checked={bw}
              aria-label={lang === 'ru' ? 'Чёрно-белое (испытание)' : 'Grayscale (challenge)'}
              className="dd-splash-switch"
              onClick={toggleBw}
            >
              <span className="dd-splash-switch__track" aria-hidden="true">
                <span className="dd-splash-switch__thumb" />
              </span>
              <span className="dd-splash-switch__text">{lang === 'ru' ? 'Чёрно-белое' : 'Grayscale'}</span>
              <span className="dd-splash-switch__note">{lang === 'ru' ? 'испытание' : 'challenge'}</span>
            </button>
          )}
        </>
      }
      help={<SplashHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={onGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          mode="splash"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={artPath}
          background={answer.images.background}
          color={answer.color}
          answerCaption={L(KIND_LABEL[kind])}
          shareRows={shareRows}
          shareExtra={bwChallenge ? L(BW_SHARE) : undefined}
        >
          <PortraitGallery images={answer.images} name={L(answer.name)} active={kind} lang={lang} />
          {bwChallenge && (
            <p className="dd-splash-win__bw">
              <span className="dd-badge dd-badge--gold">
                {lang === 'ru' ? 'Испытание «Чёрно-белое» пройдено' : 'Grayscale challenge complete'}
              </span>
            </p>
          )}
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
          Turn on <b>Grayscale</b> to hide the colours until you win. If it stays on for every guess, your share text says so.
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
        Включи <b>«Чёрно-белое»</b>, чтобы скрыть цвета до победы. Если режим был включён на всех попытках, это попадёт в текст «Поделиться».
      </p>
    </>
  )
}

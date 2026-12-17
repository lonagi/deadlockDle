import '../styles/modes/item.css'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { items as ALL_ITEMS } from '../data'
import type { Item as ShopItem, ItemCategory } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerItem, getItem, variant, puzzleSeed, type PuzzleSeed } from '../lib/schedule'
import { itemCandidates } from '../lib/candidates'
import { asset } from '../lib/assets'
import { useBlobUrl } from '../lib/useBlobUrl'
import { pickFocus, type Focus } from '../lib/artFocus'
import { compareExact, compareNumber, type Verdict } from '../lib/compare'
import { ITEM_CATEGORY_LABEL } from '../lib/labels'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/** Zoom of the clue picture after N wrong guesses (the last value repeats): a close-up that pulls back to the whole picture. */
const ITEM_ZOOM = [5, 4.2, 3.5, 2.9, 2.4, 2, 1.7, 1.4, 1.2, 1] as const
const zoomAt = (wrong: number): number => ITEM_ZOOM[Math.min(wrong, ITEM_ZOOM.length - 1)]
/** Wrong guesses after which the clue picture turns from grayscale to colour. */
const ITEM_COLOR_AT = 3

/** Candidate focus points for the day (all from variant()); see chooseFocus(). */
const FOCUS_CANDIDATES = 12
/** Share of opaque pixels the first (most zoomed-in) view must have (shop art is opaque, so this is a safety net). */
const MIN_COVERAGE = 0.65
/**
 * Luminance standard deviation (0–255) the first view needs, so the close-up shows part of the drawing
 * and not a patch of the flat tile background (which would be a plain grey square).
 */
const MIN_DETAIL = 26

/** Every item has its own coloured shop art; if one ever lacks it, the dropdown falls back to dark glyph tiles. */
const ALL_HAVE_SHOP_ART = ALL_ITEMS.every((it) => !!it.shopImage)

/** Category hues for the win panel tint (same values as --dd-weapon / --dd-vitality / --dd-spirit in theme.css). */
const CATEGORY_HEX: Record<ItemCategory, string> = {
  weapon: '#e58a00',
  vitality: '#00ff99',
  spirit: '#ce90ff',
}

const TYPE_LABEL = {
  active: { ru: 'Активный', en: 'Active' },
  passive: { ru: 'Пассивный', en: 'Passive' },
} satisfies Record<string, Localized>

const MARK_LABEL = {
  correct: { ru: 'верно', en: 'correct' },
  partial: { ru: 'частично', en: 'partial' },
  wrong: { ru: 'неверно', en: 'wrong' },
} satisfies Record<string, Localized>

const tierShort = (tier: number, lang: Lang): string => `${lang === 'ru' ? 'Т' : 'T'}${tier}`
const tierLong = (tier: number, lang: Lang): string => `${lang === 'ru' ? 'Тир' : 'Tier'} ${tier}`
const categoryLabel = (c: ItemCategory, lang: Lang): string => ITEM_CATEGORY_LABEL[c]?.[lang] ?? c
const typeLabel = (it: ShopItem, lang: Lang): string => (it.isActive ? TYPE_LABEL.active : TYPE_LABEL.passive)[lang]
/** Picture used for an item in lists: the unique coloured shop art, else the generic glyph. */
const itemArt = (it: ShopItem): string => it.shopImage ?? it.icon

const formatZoom = (z: number, lang: Lang): string =>
  `×${z.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 2 })}`

interface Column {
  key: 'category' | 'tier' | 'type'
  title: Localized
  verdict: (guess: ShopItem, answer: ShopItem) => Verdict
}

const ITEM_COLUMNS: Column[] = [
  {
    key: 'category',
    title: { ru: 'Категория', en: 'Category' },
    verdict: (g, a) => compareExact(g.category, a.category),
  },
  {
    key: 'tier',
    title: { ru: 'Тир', en: 'Tier' },
    verdict: (g, a) => compareNumber(g.tier, a.tier),
  },
  {
    key: 'type',
    title: { ru: 'Тип', en: 'Type' },
    verdict: (g, a) => compareExact(g.isActive, a.isActive),
  },
]

/** Plain-text value of a column (for the tile's accessible label). */
function columnText(key: Column['key'], it: ShopItem, lang: Lang): string {
  if (key === 'category') return categoryLabel(it.category, lang)
  if (key === 'tier') return `${tierShort(it.tier, lang)} · ${it.cost}`
  return typeLabel(it, lang)
}

/** "+13m" / "-1.5s" → "+13 м" / "-1,5 с" in Russian (the data has English units and decimal points). */
function localizeStat(text: string, lang: Lang): string {
  if (lang !== 'ru') return text
  return text
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/(\d)\s?m\b/g, '$1 м')
    .replace(/(\d)\s?s\b/g, '$1 с')
}

// ---------------------------------------------------------------------------
// Clue: a zoomed-in crop of the answer's shop art
// ---------------------------------------------------------------------------

function focusCandidates(seed: PuzzleSeed): Focus[] {
  return Array.from({ length: FOCUS_CANDIDATES }, (_, i) => ({
    // At ×5 the visible window spans 20–80 % of the tile: the drawing, not the frame edge.
    x: 25 + variant('item', seed, `focus-x-${i}`, 51), // 25..75 %
    y: 25 + variant('item', seed, `focus-y-${i}`, 51), // 25..75 %
  }))
}

interface Luma {
  lum: Float32Array
  w: number
  h: number
}

async function readLuma(blob: Blob): Promise<Luma | null> {
  const bitmap = await createImageBitmap(blob)
  const w = bitmap.width
  const h = bitmap.height
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || !w || !h) {
    bitmap.close()
    return null
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const { data } = ctx.getImageData(0, 0, w, h)
  const lum = new Float32Array(w * h)
  for (let i = 0; i < lum.length; i++) {
    lum[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]
  }
  return { lum, w, h }
}

/** Luminance spread inside the window visible at zoom `s` around focus `f` (same window as artFocus.coverage). */
function detailAt({ lum, w, h }: Luma, f: Focus, s: number): number {
  const x0 = Math.max(0, Math.floor(((f.x - f.x / s) / 100) * w))
  const x1 = Math.min(w, Math.ceil(((f.x + (100 - f.x) / s) / 100) * w))
  const y0 = Math.max(0, Math.floor(((f.y - f.y / s) / 100) * h))
  const y1 = Math.min(h, Math.ceil(((f.y + (100 - f.y) / s) / 100) * h))
  let n = 0
  let sum = 0
  let sumSq = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const v = lum[y * w + x]
      n++
      sum += v
      sumSq += v * v
    }
  }
  if (!n) return 0
  const mean = sum / n
  return Math.sqrt(Math.max(0, sumSq / n - mean * mean))
}

/**
 * The day's focus point: the variant() candidates whose close-up shows enough of the drawing come first
 * (else all of them, most detailed first), then pickFocus() takes the first one that isn't mostly transparent.
 * Pure function of the day and the image, so every player gets the same crop.
 */
async function chooseFocus(blob: Blob, candidates: Focus[]): Promise<Focus> {
  let ordered = candidates
  try {
    const luma = await readLuma(blob)
    if (luma) {
      const scored = candidates.map((f) => ({ f, d: detailAt(luma, f, ITEM_ZOOM[0]) }))
      const rich = scored.filter((c) => c.d >= MIN_DETAIL).map((c) => c.f)
      ordered = rich.length ? rich : [...scored].sort((a, b) => b.d - a.d).map((c) => c.f)
    }
  } catch {
    /* keep the variant() order */
  }
  return pickFocus(blob, ordered, ITEM_ZOOM[0], MIN_COVERAGE)
}

interface Clue {
  /** blob: URL from useBlobUrl, so the item slug never shows up in the DOM. */
  url: string
  focus: Focus
}

/** Picks the focus point for an already-loaded clue picture; null until it is known (the art stays hidden meanwhile). */
function useClue(url: string | null, candidates: Focus[]): Clue | null {
  const [clue, setClue] = useState<Clue | null>(null)
  useEffect(() => {
    if (!url) return
    let alive = true
    const analysed = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => chooseFocus(blob, candidates))
    // Never keep the player waiting on the analysis: after 2.5 s use the first candidate.
    let timer = 0
    const fallback = new Promise<Focus>((resolve) => {
      timer = window.setTimeout(() => resolve(candidates[0]), 2500)
    })
    Promise.race([analysed, fallback])
      .catch(() => candidates[0])
      .then((focus) => {
        if (alive) setClue({ url, focus })
      })
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [url, candidates])
  return url && clue && clue.url === url ? clue : null
}

export default function Item({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerItem(day, round)
  const game = useDailyGame('item', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  // Only the row added in this session flips in; rows restored from storage render static.
  const [freshId, setFreshId] = useState<number | null>(null)
  const [missTick, setMissTick] = useState(0)
  const [justSolved, setJustSolved] = useState(false)

  // Every item shows its own shop picture, like champion icons on Loldle. The clue is only a
  // grayscale close-up of the answer's picture, so the list can't be matched at a glance.
  const candidates = useMemo(
    () => itemCandidates(lang).map((c) => {
      const it = getItem(c.id)
      return it ? { ...c, icon: itemArt(it) } : c
    }),
    [lang],
  )

  const guessed = game.guesses.map((id) => getItem(id)).filter((it): it is ShopItem => !!it)
  const yesterday = day > 0 ? answerItem(day - 1) : undefined

  const wrong = game.solved ? game.guesses.length - 1 : game.guesses.length
  const zoom = game.solved ? 1 : zoomAt(wrong)
  const progress = (ITEM_ZOOM[0] - zoom) / (ITEM_ZOOM[0] - 1)
  const colored = game.solved || wrong >= ITEM_COLOR_AT
  const colorIn = ITEM_COLOR_AT - wrong

  const artPath = itemArt(answer)
  const focusList = useMemo(() => focusCandidates(seed), [seed])
  const clueUrl = useBlobUrl(asset(artPath))
  const clue = useClue(clueUrl, focusList)

  const onGuess = (id: number) => {
    setFreshId(id)
    if (game.addGuess(id)) setJustSolved(true)
    else setMissTick((n) => n + 1)
  }

  const shareRows = guessed.map((g) => ITEM_COLUMNS.map((c) => MARK_EMOJI[c.verdict(g, answer).mark]).join(''))
  const lastId = game.guesses[game.guesses.length - 1]

  const frameStyle = {
    '--dd-item-mode-zoom': zoom,
    '--dd-item-mode-fx': `${clue?.focus.x ?? 50}%`,
    '--dd-item-mode-fy': `${clue?.focus.y ?? 50}%`,
    '--dd-item-mode-gray': colored ? 0 : 1,
    ...(game.solved ? { '--dd-item-mode-rgb': `var(--dd-${answer.category}-rgb)` } : null),
  } as CSSProperties

  const frameClass = [
    'dd-item-mode-frame',
    clue ? '' : 'is-loading',
    game.solved ? 'is-solved' : '',
    justSolved ? 'is-revealing' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <ModeShell
      round={round}
      mode="item"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h2 className="dd-h3">
            {round > 0
              ? lang === 'ru'
                ? 'Угадай предмет из магазина!'
                : 'Guess the shop item!'
              : lang === 'ru'
                ? 'Угадай сегодняшний предмет из магазина!'
                : "Guess today's shop item!"}
          </h2>
          <p className="dd-muted">
            {lang === 'ru'
              ? 'Это кусочек картинки предмета. Каждая ошибка отдаляет её.'
              : "This is a close-up of the item's picture. Every wrong guess zooms out."}
          </p>
          <div
            className={frameClass}
            style={frameStyle}
            role="img"
            aria-label={
              game.solved
                ? L(answer.name)
                : lang === 'ru'
                  ? 'Фрагмент картинки предмета'
                  : "Fragment of the item's picture"
            }
          >
            <div className="dd-item-mode-frame__well" aria-hidden="true">
              {clue && <div className="dd-item-mode-art" style={{ backgroundImage: `url(${clue.url})` }} />}
            </div>
            {missTick > 0 && <span key={missTick} className="dd-item-mode-frame__miss" aria-hidden="true" />}
          </div>
          {!game.solved && (
            <div className="dd-item-mode-status">
              <div className="dd-item-mode-status__row">
                <span className="dd-label">{lang === 'ru' ? 'Приближение' : 'Zoom'}</span>
                <span className="dd-item-mode-status__zoom" aria-live="polite">
                  {formatZoom(zoom, lang)}
                </span>
              </div>
              <div className="dd-progress" style={{ '--dd-progress': progress } as CSSProperties} aria-hidden="true">
                <div className="dd-progress__bar" />
              </div>
              <span className={`dd-badge dd-badge--pill ${colored ? 'dd-badge--gold' : 'dd-badge--muted'}`}>
                {colored
                  ? lang === 'ru'
                    ? 'Цвет открыт'
                    : 'Colour revealed'
                  : lang === 'ru'
                    ? `Цвет — ${triesAfter(colorIn, lang)}`
                    : `Colour ${triesAfter(colorIn, lang)}`}
              </span>
            </div>
          )}
        </>
      }
      help={<ItemHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayItem'), name: L(yesterday.name), icon: itemArt(yesterday) } : undefined}
    >
      {!game.solved && (
        <GuessInput
          candidates={candidates}
          excluded={game.guesses}
          onGuess={onGuess}
          placeholder={t('placeholderItem')}
          avatarClassName={ALL_HAVE_SHOP_ART ? 'dd-item-mode-avatar' : 'is-glyph'}
        />
      )}

      {game.solved && (
        <div className="dd-item-mode-win">
          <WinPanel
            round={round}
            mode="item"
            day={day}
            tries={game.guesses.length}
            answerName={L(answer.name)}
            portrait={artPath}
            color={CATEGORY_HEX[answer.category]}
            answerCaption={`${categoryLabel(answer.category, lang)} · ${tierLong(answer.tier, lang)}`}
            shareRows={shareRows}
          >
            <ItemCard item={answer} lang={lang} />
          </WinPanel>
        </div>
      )}

      {guessed.length > 0 && (
        <div
          className="dd-board dd-item-mode-board"
          style={{ '--dd-cols': ITEM_COLUMNS.length + 1 } as CSSProperties}
          role="table"
          aria-label={t('guesses')}
        >
          <div className="dd-board__head" role="row">
            <span role="columnheader">{lang === 'ru' ? 'Предмет' : 'Item'}</span>
            {ITEM_COLUMNS.map((c) => (
              <span key={c.key} role="columnheader">
                {L(c.title)}
              </span>
            ))}
          </div>
          {[...guessed].reverse().map((g) => {
            const animate = freshId === g.id && g.id === lastId
            const isWin = g.id === answer.id
            return (
              <div className={`dd-board__row${animate ? ' is-new' : ''}${isWin ? ' is-win' : ''}`} role="row" key={g.id}>
                <div
                  className={`dd-tile dd-item-mode-name dd-item-mode-name--${g.category}`}
                  role="cell"
                  title={L(g.name)}
                >
                  <span className={`dd-item-mode-name__art${g.shopImage ? '' : ' is-glyph'}`} aria-hidden="true">
                    <img src={asset(itemArt(g))} alt="" loading="lazy" />
                  </span>
                  <span className="dd-item-mode-name__text">{L(g.name)}</span>
                </div>
                {ITEM_COLUMNS.map((c, i) => {
                  const v = c.verdict(g, answer)
                  const arrow = v.arrow
                    ? lang === 'ru'
                      ? v.arrow === 'up'
                        ? ', ответ выше'
                        : ', ответ ниже'
                      : v.arrow === 'up'
                        ? ', answer is higher'
                        : ', answer is lower'
                    : ''
                  return (
                    <div
                      key={c.key}
                      role="cell"
                      aria-label={`${L(c.title)}: ${columnText(c.key, g, lang)} — ${L(MARK_LABEL[v.mark])}${arrow}`}
                      className={`dd-tile dd-tile--${v.mark}${v.arrow ? ` dd-tile--${v.arrow}` : ''}${animate ? ' is-revealing' : ''}`}
                      style={{ '--i': i + 1 } as CSSProperties}
                    >
                      <TileValue col={c.key} item={g} lang={lang} />
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      {guessed.length > 0 && <Legend lang={lang} />}
    </ModeShell>
  )
}

function TileValue({ col, item, lang }: { col: Column['key']; item: ShopItem; lang: Lang }) {
  if (col === 'category') {
    return (
      <span className={`dd-item-mode-cat dd-item-mode-cat--${item.category}`} aria-hidden="true">
        <img className="dd-tile__icon" src={asset(`img/ui/cat-${item.category}.svg`)} alt="" />
        <span className="dd-item-mode-cat__label">{categoryLabel(item.category, lang)}</span>
      </span>
    )
  }
  if (col === 'tier') {
    return (
      <span className="dd-item-mode-tier" aria-hidden="true">
        <span className="dd-item-mode-tier__value">{tierShort(item.tier, lang)}</span>
        <span className="dd-item-mode-cost">
          <span className="dd-icon dd-icon--souls" />
          {item.cost}
        </span>
      </span>
    )
  }
  return <span aria-hidden="true">{typeLabel(item, lang)}</span>
}

/** Shop-style card shown in the win panel: cost, type, up to 4 stats and the description. */
function ItemCard({ item, lang }: { item: ShopItem; lang: Lang }) {
  const stats = [...item.stats].sort((a, b) => Number(b.elevated) - Number(a.elevated)).slice(0, 4)
  const description = item.description?.[lang] || item.description?.[lang === 'ru' ? 'en' : 'ru']
  return (
    <div className={`dd-item dd-item--${item.category} dd-item-mode-card`}>
      <div className="dd-item-mode-card__head">
        <span className="dd-item__name">{item.name[lang] || item.name.en}</span>
        <span className="dd-item__cost">
          <span className="dd-icon dd-icon--souls" aria-hidden="true" />
          {item.cost}
        </span>
      </div>
      <p className="dd-item-mode-card__tags">
        {categoryLabel(item.category, lang)} · {tierLong(item.tier, lang)} · {typeLabel(item, lang)}
      </p>
      {stats.length > 0 && (
        <ul className="dd-item-mode-card__stats">
          {stats.map((s, i) => (
            <li key={i} className={s.elevated ? 'is-elevated' : undefined}>
              <b>{localizeStat(s.text, lang)}</b> {s.label[lang] || s.label.en}
            </li>
          ))}
        </ul>
      )}
      {description && <p className="dd-item-mode-card__desc">{description}</p>}
    </div>
  )
}

function Legend({ lang }: { lang: Lang }) {
  return (
    <div className="dd-legend" aria-label={lang === 'ru' ? 'Цветовые индикаторы' : 'Color indicators'}>
      <span className="dd-legend__item">
        <span className="dd-legend__swatch dd-legend__swatch--correct" />
        {lang === 'ru' ? 'Верно' : 'Correct'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-legend__swatch dd-legend__swatch--wrong" />
        {lang === 'ru' ? 'Неверно' : 'Wrong'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-arrow-up" />
        {lang === 'ru' ? 'Тир выше' : 'Higher tier'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-arrow-down" />
        {lang === 'ru' ? 'Тир ниже' : 'Lower tier'}
      </span>
    </div>
  )
}

function ItemHelp({ lang }: { lang: Lang }) {
  const steps = ITEM_ZOOM.length - 1
  if (lang === 'en') {
    return (
      <>
        <p>Guess today's item from the Deadlock shop. A new item every day at midnight Moscow time (UTC+3).</p>
        <ul>
          <li>
            You see a close-up of the item's shop picture at {formatZoom(ITEM_ZOOM[0], 'en')} zoom, in black and white.
          </li>
          <li>Every wrong guess zooms the picture out; after {steps} misses the whole picture is visible.</li>
          <li>
            After {ITEM_COLOR_AT} wrong guesses the picture turns to colour (the colour also hints at the category).
          </li>
          <li>The suggestion list shows every item's shop picture — compare its shapes with the fragment.</li>
        </ul>
        <p>Each guess also shows how its properties compare to the answer:</p>
        <ul>
          <li><b className="dd-c-correct">Green</b> — exact match.</li>
          <li><b className="dd-c-wrong">Red</b> — no match. The ↑ / ↓ arrow on the tier shows whether the answer's tier is higher or lower.</li>
        </ul>
        <h3>Columns</h3>
        <ul>
          <li><b>Category</b> — the shop tab: Weapon, Vitality or Spirit.</li>
          <li><b>Tier</b> — 1 to 4 (800, 1600, 3200, 6400 souls), plus tier 5 for legendary items (9999).</li>
          <li><b>Type</b> — Active (used with a key) or Passive.</li>
        </ul>
        <p>Guesses are unlimited; every item can be tried once.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай сегодняшний предмет из магазина Deadlock. Новый предмет — каждый день в полночь по Москве (UTC+3).</p>
      <ul>
        <li>
          Перед тобой кусочек картинки предмета из магазина — в приближении {formatZoom(ITEM_ZOOM[0], 'ru')} и чёрно-белый.
        </li>
        <li>Каждая неверная попытка отдаляет картинку; после {steps} промахов она видна целиком.</li>
        <li>После {ITEM_COLOR_AT} неверных попыток появляется цвет (а с ним и подсказка о категории).</li>
        <li>В списке подсказок у каждого предмета есть его картинка — сравнивай её с фрагментом.</li>
      </ul>
      <p>Каждая попытка также показывает, насколько свойства предмета совпадают с ответом:</p>
      <ul>
        <li><b className="dd-c-correct">Зелёный</b> — точное совпадение.</li>
        <li><b className="dd-c-wrong">Красный</b> — не совпадает. Стрелка ↑ / ↓ у тира показывает, выше или ниже тир ответа.</li>
      </ul>
      <h3>Колонки</h3>
      <ul>
        <li><b>Категория</b> — вкладка магазина: Оружие, Живучесть или Духовность.</li>
        <li><b>Тир</b> — от 1 до 4 (800, 1600, 3200, 6400 душ) и 5 для легендарных предметов (9999).</li>
        <li><b>Тип</b> — Активный (используется по кнопке) или Пассивный.</li>
      </ul>
      <p>Попыток сколько угодно, каждый предмет можно назвать один раз.</p>
    </>
  )
}

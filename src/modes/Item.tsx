import '../styles/modes/item.css'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Item as ShopItem, ItemCategory } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerItem, getItem } from '../lib/schedule'
import { itemCandidates } from '../lib/candidates'
import { asset } from '../lib/assets'
import { compareExact, compareNumber, type Verdict } from '../lib/compare'
import { ITEM_CATEGORY_LABEL } from '../lib/labels'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/** Blur (px) of the clue picture after N wrong guesses; the last value is reached after 8 misses. */
const ITEM_BLUR = [16, 12, 9, 7, 5, 3.5, 2, 1, 0] as const
/** Wrong guesses after which the clue picture turns from grayscale to colour. */
const ITEM_COLOR_AT = 4
/** Transparent 1×1 SVG: an empty avatar tile (asset() passes data: URLs through unchanged). */
const BLANK_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E"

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

/**
 * The clue picture is loaded as a blob: URL, so the item slug never appears in the DOM
 * (style attribute) or in "open image in new tab" before the puzzle is solved.
 * Falls back to the plain URL if fetching fails.
 */
function useHiddenImageUrl(src: string): string | null {
  const [loaded, setLoaded] = useState<{ src: string; url: string } | null>(null)
  useEffect(() => {
    if (!src) return
    let cancelled = false
    let objectUrl: string | null = null
    const ctrl = new AbortController()
    fetch(src, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ src, url: objectUrl })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ src, url: src })
      })
    return () => {
      cancelled = true
      ctrl.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])
  return loaded && loaded.src === src ? loaded.url : null
}

/** "+13m" / "-1.5s" → "+13 м" / "-1,5 с" in Russian (the data has English units and decimal points). */
function localizeStat(text: string, lang: Lang): string {
  if (lang !== 'ru') return text
  return text
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/(\d)\s?m\b/g, '$1 м')
    .replace(/(\d)\s?s\b/g, '$1 с')
}

export default function Item({ day }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerItem(day)
  const game = useDailyGame('item', day, answer.id)
  // Only the row added in this session flips in; rows restored from storage render static.
  const [freshId, setFreshId] = useState<number | null>(null)

  // Shop-kind icons ARE the coloured shop art (= the clue picture), so they must not appear in the
  // dropdown; they get an empty dark tile instead, which keeps the names aligned with the glyph rows.
  const candidates = useMemo(
    // No pictures in the dropdown: shop art is the clue itself, and the generic glyphs often repeat
    // the clue's central symbol, so either would let players match the blurred picture visually.
    () => itemCandidates(lang).map((c) => ({ ...c, icon: BLANK_AVATAR })),
    [lang],
  )

  const guessed = game.guesses.map((id) => getItem(id)).filter((it): it is ShopItem => !!it)
  const yesterday = day > 0 ? answerItem(day - 1) : undefined

  const misses = game.solved ? game.guesses.length - 1 : game.guesses.length
  const step = Math.min(misses, ITEM_BLUR.length - 1)
  const blur = game.solved ? 0 : ITEM_BLUR[step]
  const colored = game.solved || misses >= ITEM_COLOR_AT
  const colorIn = ITEM_COLOR_AT - misses

  const artPath = answer.shopImage ?? answer.icon
  const hiddenUrl = useHiddenImageUrl(game.solved ? '' : asset(artPath))
  const clueUrl = game.solved ? asset(artPath) : hiddenUrl

  const onGuess = (id: number) => {
    setFreshId(id)
    game.addGuess(id)
  }

  const shareRows = guessed.map((g) => ITEM_COLUMNS.map((c) => MARK_EMOJI[c.verdict(g, answer).mark]).join(''))
  const lastId = game.guesses[game.guesses.length - 1]

  const clueStyle = {
    '--dd-blur': `${blur}px`,
    '--dd-item-mode-gray': colored ? 0 : 1,
    ...(game.solved ? { '--dd-item-mode-rgb': `var(--dd-${answer.category}-rgb)` } : null),
  } as CSSProperties

  return (
    <ModeShell
      mode="item"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">{lang === 'ru' ? 'Угадай сегодняшний предмет из магазина!' : "Guess today's shop item!"}</h1>
          <p className="dd-muted">
            {lang === 'ru' ? 'Картинка становится чётче с каждой попыткой.' : 'The picture gets sharper with every guess.'}
          </p>
          <div className={`dd-item-mode-frame${game.solved ? ' is-solved' : ''}`} style={clueStyle}>
            <div
              className={`dd-item-mode-art${clueUrl ? ' is-loaded' : ''}`}
              style={clueUrl ? { backgroundImage: `url(${clueUrl})` } : undefined}
              role="img"
              aria-label={
                game.solved
                  ? L(answer.name)
                  : lang === 'ru'
                    ? 'Размытое изображение предмета'
                    : 'Blurred item picture'
              }
            />
          </div>
          {!game.solved && (
            <div className="dd-item-mode-status">
              <div
                className="dd-progress dd-item-mode-progress"
                style={{ '--dd-progress': step / (ITEM_BLUR.length - 1) } as CSSProperties}
                role="progressbar"
                aria-label={lang === 'ru' ? 'Чёткость картинки' : 'Picture clarity'}
                aria-valuemin={0}
                aria-valuemax={ITEM_BLUR.length - 1}
                aria-valuenow={step}
              >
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
      yesterday={
        yesterday
          ? { label: t('yesterdayItem'), name: L(yesterday.name), icon: yesterday.shopImage ?? yesterday.icon }
          : undefined
      }
    >
      {!game.solved && (
        <GuessInput
          candidates={candidates}
          excluded={game.guesses}
          onGuess={onGuess}
          placeholder={t('placeholderItem')}
          avatarClassName="is-glyph"
        />
      )}

      {game.solved && (
        <div className="dd-item-mode-win">
          <WinPanel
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
                  <span className="dd-item-mode-name__art" aria-hidden="true">
                    <img src={asset(g.shopImage ?? g.icon)} alt="" loading="lazy" />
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
  if (lang === 'en') {
    return (
      <>
        <p>Guess today's item from the Deadlock shop. A new item every day at midnight Moscow time (UTC+3).</p>
        <p>
          You see the item's shop picture — blurred and in black and white. Every wrong guess makes it sharper, and after{' '}
          {ITEM_COLOR_AT} wrong guesses it turns to colour (the colour gives away the category).
        </p>
        <p>Each guess also shows how its properties compare to the answer:</p>
        <ul>
          <li><b className="dd-c-correct">Green</b> — exact match.</li>
          <li><b className="dd-c-wrong">Red</b> — no match. ⬆️⬇️ arrows on the tier show whether the answer's tier is higher or lower.</li>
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
      <p>
        Перед тобой картинка предмета из магазина — размытая и чёрно-белая. С каждой ошибкой она становится чётче, а после{' '}
        {ITEM_COLOR_AT} неверных попыток появляется цвет (а с ним и подсказка о категории).
      </p>
      <p>Каждая попытка также показывает, насколько свойства предмета совпадают с ответом:</p>
      <ul>
        <li><b className="dd-c-correct">Зелёный</b> — точное совпадение.</li>
        <li><b className="dd-c-wrong">Красный</b> — не совпадает. Стрелки ⬆️⬇️ у тира показывают, выше или ниже тир ответа.</li>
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

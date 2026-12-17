import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Hero } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, variant } from '../lib/schedule'
import { usableQuotes } from '../lib/pools'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { compareDate, compareExact, compareNumber, compareSet, type Verdict } from '../lib/compare'
import { GENDER_LABEL, HERO_TYPE_LABEL, formatMonthYear, speciesLabel } from '../lib/labels'
import { MARK_EMOJI } from '../lib/share'
import { useBlobUrl } from '../lib/useBlobUrl'
import { pickFocus, type Focus } from '../lib/artFocus'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { WinPanel } from '../components/WinPanel'
import { IconAbility, IconLock, IconQuote, IconSplash } from '../components/icons'
import type { ModeProps } from './registry'

interface Column {
  key: string
  title: Localized
  verdict: (guess: Hero, answer: Hero) => Verdict
  text: (h: Hero, lang: Lang) => string
}

const speciesOf = (h: Hero): string[] => (h.species && h.species.length ? h.species : ['Unknown'])
const weaponKey = (h: Hero): string => h.weapon?.en ?? '—'

const CLASSIC_COLUMNS: Column[] = [
  {
    key: 'gender',
    title: { ru: 'Пол', en: 'Gender' },
    verdict: (g, a) => compareExact(g.gender, a.gender),
    text: (h, lang) => GENDER_LABEL[h.gender]?.[lang] ?? h.gender,
  },
  {
    key: 'type',
    title: { ru: 'Тип', en: 'Type' },
    verdict: (g, a) => compareExact(g.heroType, a.heroType),
    text: (h, lang) => HERO_TYPE_LABEL[h.heroType]?.[lang] ?? h.heroType,
  },
  {
    key: 'species',
    title: { ru: 'Раса', en: 'Species' },
    verdict: (g, a) => compareSet(speciesOf(g), speciesOf(a)),
    text: (h, lang) => speciesOf(h).map((s) => speciesLabel(s)[lang]).join(', '),
  },
  {
    key: 'weapon',
    title: { ru: 'Оружие', en: 'Weapon' },
    verdict: (g, a) => compareExact(weaponKey(g), weaponKey(a)),
    text: (h, lang) => (h.weapon ? h.weapon[lang] || h.weapon.en : lang === 'ru' ? 'Особое' : 'Special'),
  },
  {
    key: 'complexity',
    title: { ru: 'Сложность', en: 'Complexity' },
    verdict: (g, a) => compareNumber(g.complexity, a.complexity),
    text: (h) => '★'.repeat(h.complexity),
  },
  {
    key: 'health',
    title: { ru: 'Здоровье', en: 'Health' },
    verdict: (g, a) => compareNumber(g.stats.maxHealth, a.stats.maxHealth),
    text: (h) => String(h.stats.maxHealth ?? '?'),
  },
  {
    key: 'release',
    title: { ru: 'Дата выхода', en: 'Release' },
    verdict: (g, a) => compareDate(g.releaseDate, a.releaseDate),
    text: (h, lang) => formatMonthYear(h.releaseDate, lang),
  },
]

/** Guess count at which each clue unlocks. */
const HINT_AT = { quote: 5, ability: 9, art: 13 } as const

/** Zoom of the Classic "Art" clue (a fragment of the portrait). */
const ART_ZOOM = 3.4

/** Picks a focus point whose zoomed-in fragment is mostly opaque (portraits have transparent corners). */
function useArtFocus(url: string | null, candidates: Focus[]): Focus | null {
  const [found, setFound] = useState<{ url: string; focus: Focus } | null>(null)
  useEffect(() => {
    if (!url) return
    let alive = true
    fetch(url)
      .then((r) => r.blob())
      .then((blob) => pickFocus(blob, candidates, ART_ZOOM, 0.6))
      .catch(() => candidates[0])
      .then((focus) => {
        if (alive) setFound({ url, focus })
      })
    return () => {
      alive = false
    }
  }, [url, candidates])
  return url && found && found.url === url ? found.focus : null
}

export default function Classic({ day }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('classic', day)
  const game = useDailyGame('classic', day, answer.id)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  const [hint, setHint] = useState<null | 'quote' | 'ability' | 'art'>(null)
  /** Id of the guess made in this session, so only that row plays the flip animation. */
  const [freshId, setFreshId] = useState<number | null>(null)

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('classic', day - 1) : undefined

  const quotes = usableQuotes(answer)
  const quote = quotes.length ? quotes[variant('classic', day, 'quote', quotes.length)] : undefined
  const ability = answer.abilities.length ? answer.abilities[variant('classic', day, 'ability', answer.abilities.length)] : undefined
  const artSrc = answer.images.card || answer.images.critical || answer.images.gloat
  // Clue images go through blob: URLs so the hero slug in the file path never reaches the DOM.
  // Loaded only once the clue is opened, so the network log doesn't show the hero before that.
  const abilityUrl = useBlobUrl(ability && hint === 'ability' ? asset(ability.icon) : null)
  const artUrl = useBlobUrl(artSrc && hint === 'art' ? asset(artSrc) : null)
  const artCandidates = useMemo(
    () =>
      Array.from({ length: 10 }, (_, k) => ({
        x: 25 + variant('classic', day, `art-x-${k}`, 51),
        y: 15 + variant('classic', day, `art-y-${k}`, 41),
      })),
    [day],
  )
  const artFocus = useArtFocus(artUrl, artCandidates)

  const onGuess = (id: number) => {
    setFreshId(id)
    game.addGuess(id)
  }

  const shareRows = guessed.map((g) => CLASSIC_COLUMNS.map((c) => MARK_EMOJI[c.verdict(g, answer).mark]).join(''))

  const hints = [
    { key: 'quote' as const, at: HINT_AT.quote, Icon: IconQuote, label: { ru: 'Цитата', en: 'Quote' }, available: !!quote },
    { key: 'ability' as const, at: HINT_AT.ability, Icon: IconAbility, label: { ru: 'Умение', en: 'Ability' }, available: !!ability },
    { key: 'art' as const, at: HINT_AT.art, Icon: IconSplash, label: { ru: 'Арт', en: 'Art' }, available: !!artSrc },
  ].filter((h) => h.available)

  const lastId = game.guesses[game.guesses.length - 1]

  return (
    <ModeShell
      mode="classic"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">{lang === 'ru' ? 'Угадай сегодняшнего героя Deadlock!' : "Guess today's Deadlock hero!"}</h1>
          {game.guesses.length === 0 && (
            <p className="dd-muted">{lang === 'ru' ? 'Введите любого героя, чтобы начать.' : 'Type any hero to begin.'}</p>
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
                    onClick={() => setHint(hint === h.key ? null : h.key)}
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
          {hint === 'quote' && quote && (
            <div className="dd-hint-reveal">
              <p className="dd-clue__quote">{quote.text}</p>
            </div>
          )}
          {hint === 'ability' && ability && (
            <div className="dd-hint-reveal">
              <span className="dd-ability">
                {abilityUrl && <img src={abilityUrl} alt={lang === 'ru' ? 'Иконка умения' : 'Ability icon'} />}
              </span>
            </div>
          )}
          {hint === 'art' && artSrc && (
            <div className="dd-hint-reveal">
              <div className="dd-art-crop" role="img" aria-label={lang === 'ru' ? 'Фрагмент арта' : 'Art fragment'}>
                {artUrl && artFocus && (
                  <div
                    className="dd-art-crop__img"
                    style={{
                      backgroundImage: `url(${artUrl})`,
                      transform: `scale(${ART_ZOOM})`,
                      transformOrigin: `${artFocus.x}% ${artFocus.y}%`,
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </>
      }
      help={<ClassicHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!game.solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={onGuess} placeholder={t('placeholderHero')} />
      )}

      {game.solved && (
        <WinPanel
          mode="classic"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={answer.images.card}
          background={answer.images.background}
          color={answer.color}
          answerCaption={answer.role ? L(answer.role) : undefined}
          shareRows={shareRows}
        />
      )}

      {guessed.length > 0 && (
        <div className="dd-board" style={{ '--dd-cols': CLASSIC_COLUMNS.length + 1 } as CSSProperties} role="table" aria-label={t('guesses')}>
          <div className="dd-board__head" role="row">
            <span role="columnheader">{lang === 'ru' ? 'Герой' : 'Hero'}</span>
            {CLASSIC_COLUMNS.map((c) => (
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
                  className="dd-tile dd-tile--hero"
                  role="cell"
                  title={L(g.name)}
                  style={{ '--hero': heroRgb(g.color) } as CSSProperties}
                >
                  <img src={asset(g.images.icon)} alt={L(g.name)} />
                </div>
                {CLASSIC_COLUMNS.map((c, i) => {
                  const v = c.verdict(g, answer)
                  return (
                    <div
                      key={c.key}
                      role="cell"
                      className={`dd-tile dd-tile--${v.mark}${v.arrow ? ` dd-tile--${v.arrow}` : ''}${animate ? ' is-revealing' : ''}`}
                      style={{ '--i': i + 1 } as CSSProperties}
                    >
                      <span>{c.text(g, lang)}</span>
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

function Legend({ lang }: { lang: Lang }) {
  return (
    <div className="dd-legend" aria-label={lang === 'ru' ? 'Цветовые индикаторы' : 'Color indicators'}>
      <span className="dd-legend__item">
        <span className="dd-legend__swatch dd-legend__swatch--correct" />
        {lang === 'ru' ? 'Верно' : 'Correct'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-legend__swatch dd-legend__swatch--partial" />
        {lang === 'ru' ? 'Частично' : 'Partial'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-legend__swatch dd-legend__swatch--wrong" />
        {lang === 'ru' ? 'Неверно' : 'Wrong'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-arrow-up" />
        {lang === 'ru' ? 'Больше / позже' : 'Higher / later'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-arrow-down" />
        {lang === 'ru' ? 'Меньше / раньше' : 'Lower / earlier'}
      </span>
    </div>
  )
}

function ClassicHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Guess today's hero from Valve's Deadlock. A new hero every day at midnight Moscow time (UTC+3).</p>
        <p>Type any hero — the tiles show how close each property is to the answer:</p>
        <ul>
          <li><b className="dd-c-correct">Green</b> — exact match.</li>
          <li><b className="dd-c-partial">Orange</b> — partial match (shares a species, or released the same year).</li>
          <li><b className="dd-c-wrong">Red</b> — no match. ⬆️⬇️ arrows show whether the answer is higher/later or lower/earlier.</li>
        </ul>
        <h3>Columns</h3>
        <ul>
          <li><b>Gender</b> — male, female or other.</li>
          <li><b>Type</b> — the in-game hero category: Mystic, Marksman, Brawler, Support, Assassin.</li>
          <li><b>Species</b> — from the Deadlock Wiki lore (Human, Undead, Ixian, Vampire…). Several values possible.</li>
          <li><b>Weapon</b> — the weapon style tag shown in the hero menu (Pistol, Spreadshot, Burst Fire…).</li>
          <li><b>Complexity</b> — the 1–4 star difficulty rating from the hero menu.</li>
          <li><b>Health</b> — base max health at level 1.</li>
          <li><b>Release</b> — when the hero became playable.</li>
        </ul>
        <h3>Clues</h3>
        <p>After {HINT_AT.quote}, {HINT_AT.ability} and {HINT_AT.art} guesses you unlock a voice line, an ability icon and a fragment of the hero's art.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай сегодняшнего героя из Deadlock от Valve. Новый герой — каждый день в полночь по Москве (UTC+3).</p>
      <p>Введи любого героя — плитки покажут, насколько каждое свойство близко к ответу:</p>
      <ul>
        <li><b className="dd-c-correct">Зелёный</b> — точное совпадение.</li>
        <li><b className="dd-c-partial">Оранжевый</b> — частичное совпадение (общая раса или выход в тот же год).</li>
        <li><b className="dd-c-wrong">Красный</b> — не совпадает. Стрелки ⬆️⬇️ показывают, больше/позже или меньше/раньше ответ.</li>
      </ul>
      <h3>Колонки</h3>
      <ul>
        <li><b>Пол</b> — мужчина, женщина или другое.</li>
        <li><b>Тип</b> — категория героя в игре: Мистик, Стрелок, Боец, Поддержка, Убийца.</li>
        <li><b>Раса</b> — по лору из Deadlock Wiki (Человек, Нежить, Иксиец, Вампир…). Может быть несколько.</li>
        <li><b>Оружие</b> — тег стиля оружия из меню героя (Пистолет, Огонь вразброс, Огонь очередями…).</li>
        <li><b>Сложность</b> — рейтинг сложности героя от 1 до 4 звёзд.</li>
        <li><b>Здоровье</b> — базовый запас здоровья на 1 уровне.</li>
        <li><b>Дата выхода</b> — когда герой стал доступен для игры.</li>
      </ul>
      <h3>Подсказки</h3>
      <p>После {HINT_AT.quote}, {HINT_AT.ability} и {HINT_AT.art} попыток открываются реплика героя, иконка умения и фрагмент арта.</p>
    </>
  )
}

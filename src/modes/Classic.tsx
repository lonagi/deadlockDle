import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { Hero } from '../data/types'
import { triesAfter, useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, variant, puzzleSeed } from '../lib/schedule'
import { usableQuotes } from '../lib/pools'
import { useHeroQuotes } from '../lib/quotes'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { compareDamage, compareExact, compareNumber, compareSet, type Verdict } from '../lib/compare'
import { ABILITY_TAG_LABEL, DAMAGE_LABEL, GENDER_LABEL, ULTIMATE_LABEL, speciesLabel } from '../lib/labels'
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
  /** Wider column (the ability tags). */
  wide?: boolean
  /** Custom tile content (e.g. tags with the shared ones highlighted). */
  render?: (guess: Hero, answer: Hero, lang: Lang) => ReactNode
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
    key: 'damage',
    title: { ru: 'Урон', en: 'Damage' },
    verdict: (g, a) => compareDamage(g.damage, a.damage),
    text: (h, lang) => (h.damage ? DAMAGE_LABEL[h.damage][lang] : '?'),
  },
  {
    key: 'abilities',
    title: { ru: 'Умения', en: 'Abilities' },
    verdict: (g, a) => compareSet(g.abilityTags ?? [], a.abilityTags ?? []),
    text: (h, lang) => (h.abilityTags?.length ? h.abilityTags.map((t) => ABILITY_TAG_LABEL[t][lang]).join(' · ') : '?'),
    // Shared tags are bright, the rest dimmed, so a partial (orange) tile says WHICH tags match.
    render: (g, a, lang) =>
      g.abilityTags?.length ? (
        <span className="dd-tags">
          {g.abilityTags.map((tag) => (
            <span key={tag} className={a.abilityTags?.includes(tag) ? 'dd-tag is-hit' : 'dd-tag'}>
              {ABILITY_TAG_LABEL[tag][lang]}
            </span>
          ))}
        </span>
      ) : (
        '?'
      ),
    wide: true,
  },
  {
    key: 'ultimate',
    title: { ru: 'Ульта', en: 'Ultimate' },
    verdict: (g, a) => compareExact(g.ultimateType ?? '?', a.ultimateType ?? '?'),
    text: (h, lang) => (h.ultimateType ? ULTIMATE_LABEL[h.ultimateType][lang] : '?'),
  },
  {
    key: 'clip',
    title: { ru: 'Обойма', en: 'Clip' },
    verdict: (g, a) => compareNumber(g.stats.clipSize, a.stats.clipSize),
    text: (h) => String(h.stats.clipSize ?? '?'),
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

export default function Classic({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('classic', day, round)
  const game = useDailyGame('classic', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  const [hint, setHint] = useState<null | 'quote' | 'ability' | 'art'>(null)
  /** Id of the guess made in this session, so only that row plays the flip animation. */
  const [freshId, setFreshId] = useState<number | null>(null)

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const yesterday = day > 0 ? answerHero('classic', day - 1) : undefined

  // Voice lines are loaded only when the quote clue is opened (they live in a separate file).
  const heroQuotes = useHeroQuotes(answer.id, hint === 'quote')
  const quotes = heroQuotes.quotes ? usableQuotes(heroQuotes.quotes) : []
  const quote = quotes.length ? quotes[variant('classic', seed, 'quote', quotes.length)] : undefined
  // Main abilities only (alternate-form abilities like Silver's werewolf kit are not clues here).
  const mainAbilities = answer.abilities.filter((a) => !a.alt)
  const ability = mainAbilities.length ? mainAbilities[variant('classic', seed, 'ability', mainAbilities.length)] : undefined
  const artSrc = answer.images.card || answer.images.critical || answer.images.gloat
  // Clue images go through blob: URLs so the hero slug in the file path never reaches the DOM.
  // Loaded only once the clue is opened, so the network log doesn't show the hero before that.
  const abilityUrl = useBlobUrl(ability && hint === 'ability' ? asset(ability.icon) : null)
  const artUrl = useBlobUrl(artSrc && hint === 'art' ? asset(artSrc) : null)
  // String key: same variant() input as the number for the daily puzzle, stable for memoization.
  const seedKey = String(seed)
  const artCandidates = useMemo(
    () =>
      Array.from({ length: 10 }, (_, k) => ({
        x: 25 + variant('classic', seedKey, `art-x-${k}`, 51),
        y: 15 + variant('classic', seedKey, `art-y-${k}`, 41),
      })),
    [seedKey],
  )
  const artFocus = useArtFocus(artUrl, artCandidates)

  const onGuess = (id: number) => {
    setFreshId(id)
    game.addGuess(id)
  }

  const shareRows = guessed.map((g) => CLASSIC_COLUMNS.map((c) => MARK_EMOJI[c.verdict(g, answer).mark]).join(''))

  const hints = [
    { key: 'quote' as const, at: HINT_AT.quote, Icon: IconQuote, label: { ru: 'Цитата', en: 'Quote' }, available: answer.quoteCount > 0 },
    { key: 'ability' as const, at: HINT_AT.ability, Icon: IconAbility, label: { ru: 'Умение', en: 'Ability' }, available: !!ability },
    { key: 'art' as const, at: HINT_AT.art, Icon: IconSplash, label: { ru: 'Арт', en: 'Art' }, available: !!artSrc },
  ].filter((h) => h.available)

  const lastId = game.guesses[game.guesses.length - 1]

  return (
    <ModeShell
      round={round}
      mode="classic"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">
            {round > 0
              ? lang === 'ru'
                ? 'Угадай героя Deadlock!'
                : 'Guess the Deadlock hero!'
              : lang === 'ru'
                ? 'Угадай сегодняшнего героя Deadlock!'
                : "Guess today's Deadlock hero!"}
          </h1>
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
          {hint === 'quote' && !quote && (
            <div className="dd-hint-reveal">
              <p className="dd-muted">{heroQuotes.error ? (lang === 'ru' ? 'Не удалось загрузить цитату' : 'Could not load the quote') : lang === 'ru' ? 'Загрузка…' : 'Loading…'}</p>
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
          round={round}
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
        <div className="dd-board dd-board--classic" style={{ '--dd-cols': CLASSIC_COLUMNS.length + 1 } as CSSProperties} role="table" aria-label={t('guesses')}>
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
                      className={`dd-tile dd-tile--${v.mark}${v.arrow ? ` dd-tile--${v.arrow}` : ''}${c.wide ? ' dd-tile--wide' : ''}${animate ? ' is-revealing' : ''}`}
                      style={{ '--i': i + 1 } as CSSProperties}
                    >
                      <span>{c.render ? c.render(g, answer, lang) : c.text(g, lang)}</span>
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
        {lang === 'ru' ? 'Больше' : 'More'}
      </span>
      <span className="dd-legend__item">
        <span className="dd-arrow-down" />
        {lang === 'ru' ? 'Меньше' : 'Fewer'}
      </span>
    </div>
  )
}

function ClassicHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Guess the Deadlock hero. Type any hero — each tile shows how close that property is to the answer.</p>
        <ul>
          <li><b className="dd-c-correct">Green</b> — exact match. <b className="dd-c-partial">Orange</b> — partial (some tags or a species in common; "Hybrid" damage vs bullets/spirit). <b className="dd-c-wrong">Red</b> — no match; arrows on Clip show if the answer has more or fewer bullets.</li>
          <li><b>Gender</b>, <b>Species</b> (wiki lore), <b>Weapon</b> (the weapon style tag from the hero menu).</li>
          <li><b>Damage</b> — where the hero's damage really comes from, measured from what players buy: Bullets, Spirit or Hybrid.</li>
          <li><b>Abilities</b> — what the 4 abilities do: Mobility, Control (stuns, slows, pulls), Heal, Shield, Stealth, Summon, Zone, Buff, Burst.</li>
          <li><b>Ultimate</b> — what the ultimate does. <b>Clip</b> — base magazine size.</li>
        </ul>
        <p>A voice line, an ability icon and a piece of art unlock after {HINT_AT.quote}, {HINT_AT.ability} and {HINT_AT.art} guesses. After a win you can keep playing with “Another puzzle”.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай героя Deadlock. Введи любого героя — плитки покажут, насколько каждое свойство близко к ответу.</p>
      <ul>
        <li><b className="dd-c-correct">Зелёный</b> — точно. <b className="dd-c-partial">Оранжевый</b> — частично (есть общие теги или раса; «Гибрид» против пуль/духовного урона). <b className="dd-c-wrong">Красный</b> — мимо; стрелки у «Обоймы» — больше или меньше патронов у ответа.</li>
        <li><b>Пол</b>, <b>Раса</b> (по лору вики), <b>Оружие</b> (тег стиля оружия из меню героя).</li>
        <li><b>Урон</b> — откуда на самом деле идёт урон героя, по реальным сборкам игроков: Пули, Духовный или Гибрид.</li>
        <li><b>Умения</b> — что делают 4 умения: Рывок, Контроль (оглушения, замедления, притягивания), Лечение, Защита, Невидимость, Призыв, Зона, Усиление, Добивание.</li>
        <li><b>Ульта</b> — что делает ультимейт. <b>Обойма</b> — базовый размер магазина.</li>
      </ul>
      <p>Реплика, иконка умения и фрагмент арта открываются после {HINT_AT.quote}, {HINT_AT.ability} и {HINT_AT.art} попыток. После победы можно играть дальше — кнопка «Ещё загадка».</p>
    </>
  )
}

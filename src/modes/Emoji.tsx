import '../styles/modes/emoji.css'
import { useMemo, useState, type CSSProperties } from 'react'
import type { Hero } from '../data/types'
import { useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/**
 * Every hero has exactly five emoji in the same category order (data/raw/emoji.json "slots"),
 * so players learn what each position means.
 */
const SLOTS: readonly { key: string; label: Localized }[] = [
  { key: 'look', label: { ru: 'Образ', en: 'Look' } },
  { key: 'role', label: { ru: 'Роль', en: 'Role' } },
  { key: 'weapon', label: { ru: 'Оружие', en: 'Weapon' } },
  { key: 'ability', label: { ru: 'Умение', en: 'Ability' } },
  { key: 'ultimate', label: { ru: 'Ульта', en: 'Ultimate' } },
]

/** Emoji visible before the first guess (look + role); each wrong guess opens one more. */
const START = 2

/** The role slot uses a fixed vocabulary (shown in the help and as a tooltip). */
const ROLE_VOCAB: readonly [string, Localized][] = [
  ['🛡️', { ru: 'танк', en: 'tank' }],
  ['🥊', { ru: 'боец ближнего боя', en: 'close-range brawler' }],
  ['🗡️', { ru: 'убийца', en: 'assassin' }],
  ['🎯', { ru: 'стрелок, снайпер', en: 'marksman, sniper' }],
  ['🩹', { ru: 'лекарь, поддержка', en: 'healer, support' }],
  ['🔮', { ru: 'маг — урон умениями', en: 'caster — ability damage' }],
  ['🕸️', { ru: 'контроль — оглушает, замедляет, тянет', en: 'control — stuns, slows, pulls' }],
]

/** The weapon slot follows the in-game gun types (the "Weapon" column of Classic mode). */
const WEAPON_VOCAB: readonly [string, Localized][] = [
  ['🔫', { ru: 'пистолет, огонь очередями', en: 'pistol, burst fire' }],
  ['💥', { ru: 'дробовик, огонь вразброс', en: 'shotgun, spreadshot' }],
  ['💨', { ru: 'беглый огонь, ближняя дистанция', en: 'rapid fire, close range' }],
  ['🔭', { ru: 'дальняя дистанция', en: 'long range' }],
  ['🏹', { ru: 'лук, арбалет', en: 'bow, crossbow' }],
  ['🔦', { ru: 'лучевое оружие', en: 'beam weapon' }],
  ['☄️', { ru: 'стрельба снарядами', en: 'projectile' }],
  ['💣', { ru: 'тяжёлая артиллерия, мощные выстрелы', en: 'heavy artillery, heavy hitter' }],
]

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** Visible glyphs of an emoji string ("🍞🕊️" → ["🍞", "🕊️"], "👮‍♂️" → ["👮‍♂️"]). */
function glyphs(s: string): string[] {
  if (segmenter) return [...segmenter.segment(s)].map((g) => g.segment)
  // Fallback (no Intl.Segmenter): whole emoji sequences incl. ZWJ joins and gender signs.
  return s.match(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u2640\u2642]\uFE0F?)*/gu) ?? []
}

/** Plain-words reading of a role/weapon slot ("🩹🕸️" → "healer, support + control — …"); undefined for other slots. */
function decode(slot: number, e: string, lang: Lang): string | undefined {
  const vocab = slot === 1 ? ROLE_VOCAB : slot === 2 ? WEAPON_VOCAB : null
  if (!vocab) return undefined
  const norm = (g: string) => g.replace(/\uFE0F/g, '')
  const words = glyphs(e).map((g) => vocab.find(([v]) => norm(v) === norm(g))?.[1][lang])
  if (words.some((w) => !w)) return lang === 'ru' ? 'особое' : 'special'
  return words.join(' + ')
}

export default function Emoji({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('emoji', day, round)
  const game = useDailyGame('emoji', day, answer.id, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])
  // Slots open before the latest guess: only the ones after it flip in (on first render all open slots do).
  const [revealFrom, setRevealFrom] = useState(0)

  const emoji = answer.emoji.slice(0, SLOTS.length)
  const total = emoji.length
  const revealed = game.solved ? total : Math.min(total, START + game.guesses.length)
  // Emoji the player could see when the winning guess was made.
  const needed = Math.min(total, Math.max(START, START - 1 + game.guesses.length))
  const next = !game.solved && revealed < total ? SLOTS[revealed] : undefined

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
  const hiddenText = lang === 'ru' ? 'скрыто' : 'hidden'

  return (
    <ModeShell
      round={round}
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
              {SLOTS.map((slot, i) => {
                const label = L(slot.label)
                const e = emoji[i]
                if (i >= revealed || !e) {
                  return (
                    <li key={slot.key} className={`dd-emoji-cell${i === revealed ? ' is-next' : ''}`}>
                      <div
                        className={`dd-tile dd-tile--empty dd-emoji-slot${i === revealed ? ' is-next' : ''}`}
                        role="img"
                        aria-label={`${label}: ${hiddenText}`}
                      >
                        <span aria-hidden="true">?</span>
                      </div>
                      <span className="dd-emoji-cap" aria-hidden="true">
                        {label}
                      </span>
                    </li>
                  )
                }
                const fresh = i >= revealFrom
                const meaning = decode(i, e, lang)
                return (
                  <li key={slot.key} className="dd-emoji-cell is-open">
                    <div
                      className={`dd-tile dd-emoji-slot is-open${fresh ? ' is-revealing' : ''}${glyphs(e).length > 1 ? ' is-duo' : ''}`}
                      style={{ '--i': Math.max(0, i - revealFrom) } as CSSProperties}
                      role="img"
                      aria-label={`${label}: ${e}${meaning ? ` (${meaning})` : ''}`}
                      title={meaning ? `${label}: ${meaning}` : label}
                    >
                      <span className="dd-emoji-slot__glyph" aria-hidden="true">
                        {e}
                      </span>
                    </div>
                    <span className="dd-emoji-cap" aria-hidden="true">
                      {label}
                    </span>
                    {meaning && (
                      // Visible on every device (tooltips don't exist on phones).
                      <span className="dd-emoji-meaning" aria-hidden="true">
                        {meaning}
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
            <p className="dd-muted dd-emoji-note" aria-live="polite">
              {next ? (
                <>
                  {lang === 'ru' ? 'Ошибка откроет следующую подсказку: ' : 'A wrong guess reveals the next clue: '}
                  <b className="dd-accent">{L(next.label)}</b>
                </>
              ) : lang === 'ru' ? (
                'Все подсказки открыты'
              ) : (
                'All clues are revealed'
              )}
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
          round={round}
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
            <ol className="dd-emoji-win__row">
              {emoji.map((e, i) => (
                <li key={SLOTS[i].key} className={`dd-emoji-win__item${i < needed ? ' is-used' : ''}`}>
                  <span className="dd-emoji-win__cell" aria-hidden="true">
                    {e}
                  </span>
                  <span className="dd-emoji-win__cap">{L(SLOTS[i].label)}</span>
                </li>
              ))}
            </ol>
            <p className="dd-emoji-win__score">{neededText(needed, total, lang)}</p>
          </div>
        </WinPanel>
      )}

      <GuessList rows={rows} />
    </ModeShell>
  )
}

function neededText(needed: number, total: number, lang: Lang): string {
  if (needed <= START) return lang === 'ru' ? 'Хватило первых двух эмодзи!' : 'The first two emoji were enough!'
  if (needed >= total) return lang === 'ru' ? `Понадобились все ${total} эмодзи` : `All ${total} emoji were needed`
  return lang === 'ru' ? `Хватило ${needed} из ${total} эмодзи` : `Solved with ${needed} of ${total} emoji`
}

/** One line of the help legend: "🛡️ tank". */
function Vocab({ list, lang }: { list: readonly [string, Localized][]; lang: Lang }) {
  return (
    <ul className="dd-emoji-legend__vocab">
      {list.map(([e, words]) => (
        <li key={e}>
          <span className="dd-emoji-legend__glyph" aria-hidden="true">
            {e}
          </span>{' '}
          {words[lang]}
        </li>
      ))}
    </ul>
  )
}

function EmojiHelp({ lang }: { lang: Lang }) {
  const ru = lang === 'ru'
  const [look, role, weapon, ability, ultimate] = SLOTS.map((s) => s.label[lang])
  return (
    <>
      {ru ? (
        <>
          <p>Угадай героя Deadlock по пяти эмодзи. Новая загадка — каждый день в полночь по Москве (UTC+3).</p>
          <ul>
            <li>
              Сразу открыты два эмодзи — <b>{look.toLowerCase()}</b> и <b>{role.toLowerCase()}</b>.
            </li>
            <li>Каждая неверная попытка открывает следующий: оружие → умение → ульта. После 3 ошибок видны все пять.</li>
            <li>Попыток сколько угодно, но каждого героя можно назвать только один раз.</li>
          </ul>
          <h3>Что значит каждый эмодзи</h3>
          <p>
            Порядок у всех героев одинаковый, а подпись под ячейкой подсказывает, о чём она. Иногда в ячейке два эмодзи — они читаются
            вместе.
          </p>
        </>
      ) : (
        <>
          <p>Guess the Deadlock hero described by five emoji. A new puzzle every day at midnight Moscow time (UTC+3).</p>
          <ul>
            <li>
              Two emoji are open from the start — the <b>{look.toLowerCase()}</b> and the <b>{role.toLowerCase()}</b>.
            </li>
            <li>Each wrong guess reveals the next one: weapon → ability → ultimate. After 3 wrong guesses all five are open.</li>
            <li>Guesses are unlimited, but each hero can be named only once.</li>
          </ul>
          <h3>What each emoji means</h3>
          <p>
            The order is the same for every hero, and the caption under each slot tells you what it shows. Some slots hold two emoji that
            read together.
          </p>
        </>
      )}
      <dl className="dd-emoji-legend">
        <div className="dd-emoji-legend__row">
          <dt>1 · {look}</dt>
          <dd>
            {ru
              ? 'Как герой выглядит на портрете: кто он такой и самая заметная деталь — раса, одежда, шляпа, очки.'
              : 'What the hero looks like in the portrait: what they are and their most notable feature — species, outfit, hat, glasses.'}
          </dd>
        </div>
        <div className="dd-emoji-legend__row">
          <dt>2 · {role}</dt>
          <dd>
            {ru ? 'Чем герой занят в бою:' : 'What the hero does in a fight:'}
            <Vocab list={ROLE_VOCAB} lang={lang} />
          </dd>
        </div>
        <div className="dd-emoji-legend__row">
          <dt>3 · {weapon}</dt>
          <dd>
            {ru ? 'Тип пушки — как в столбце «Оружие» классического режима:' : 'The gun type — as in the Weapon column of Classic mode:'}
            <Vocab list={WEAPON_VOCAB} lang={lang} />
            {ru ? 'Особое оружие — своим эмодзи.' : 'Special weapons get their own emoji.'}
          </dd>
        </div>
        <div className="dd-emoji-legend__row">
          <dt>4 · {ability}</dt>
          <dd>
            {ru
              ? 'Одно из обычных умений героя, нарисованное буквально — как его иконка или эффект в игре.'
              : 'One of the hero’s regular abilities, drawn literally — like its icon or in-game effect.'}
          </dd>
        </div>
        <div className="dd-emoji-legend__row">
          <dt>5 · {ultimate}</dt>
          <dd>{ru ? 'Ультимейт героя — тоже буквально.' : 'The hero’s ultimate — also drawn literally.'}</dd>
        </div>
      </dl>
      <p>
        {ru
          ? 'Под открытыми ролью и оружием написана расшифровка эмодзи. Чем меньше эмодзи понадобилось, тем лучше. В тексте «Поделиться» нет спойлеров — только число попыток и открытых эмодзи.'
          : 'Revealed role and weapon emoji have their meaning written underneath. The fewer emoji you need, the better. Your share text has no spoilers — only the number of guesses and emoji revealed.'}
      </p>
    </>
  )
}

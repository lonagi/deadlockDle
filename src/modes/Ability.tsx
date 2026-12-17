import '../styles/modes/ability.css'
import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { Ability as HeroAbility, Hero } from '../data/types'
import { useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { keys, readJSON, writeJSON } from '../lib/storage'
import { answerHero, getHero, variant, puzzleSeed } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { useBlobUrl } from '../lib/useBlobUrl'
import { ModeShell } from '../components/ModeShell'
import { ChallengeBadges, ChallengeGate, type Challenge, type ChallengeValues } from '../components/ChallengeGate'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/** Daily rotation of the icon (the "Rotation" challenge), picked with variant(). */
const ROTATIONS = [90, 180, 270] as const
/** Starting blur of the "Blur" challenge, in px; drops by 1px per wrong guess. */
const BLUR_START = 6
/** Share text: guess squares per line. */
const SHARE_ROW = 10

const TEXT = {
  title: { ru: 'Какой герой обладает этим умением?', en: 'Which hero has this ability?' },
  intro: { ru: 'Угадай героя по иконке его умения.', en: 'Guess the hero from one of their ability icons.' },
  sub: { ru: 'Введите любого героя, чтобы сделать попытку.', en: 'Type any hero to make a guess.' },
  glyph: { ru: 'Иконка умения', en: 'Ability icon' },
  challenges: { ru: 'Испытания', en: 'Challenges' },
  blurNote: { ru: 'Размытие {n} px — минус 1 px за каждую ошибку', en: 'Blur {n} px — 1 px less after every miss' },
  blurGone: { ru: 'Размытие снято', en: 'Blur gone' },
  bonusQ: { ru: 'Как называется это умение?', en: 'Name this ability' },
  bonusHint: { ru: 'Одна попытка.', en: 'One attempt.' },
  ultimate: { ru: 'Ультимейт', en: 'Ultimate' },
  slot: { ru: 'Умение {n}', en: 'Ability {n}' },
  cooldown: { ru: 'Перезарядка: {n} с', en: 'Cooldown: {n}s' },
  bonusShare: { ru: 'Бонус', en: 'Bonus' },
} satisfies Record<string, Localized>

/** Chosen on the start card before the icon is shown, then locked for the day. */
const CHALLENGES: readonly Challenge[] = [
  {
    key: 'rot',
    icon: 'rotate',
    emoji: '🔄',
    name: { ru: 'Поворот', en: 'Rotation' },
    description: { ru: 'Иконка повёрнута на 90°, 180° или 270°.', en: 'The icon is turned by 90°, 180° or 270°.' },
    defaultOn: true,
  },
  {
    key: 'blur',
    icon: 'blur',
    emoji: '🌫️',
    name: { ru: 'Размытие', en: 'Blur' },
    description: {
      ru: `Иконка размыта на ${BLUR_START} px и становится чётче на 1 px после каждой ошибки.`,
      en: `The icon starts blurred by ${BLUR_START} px and sharpens by 1 px after every miss.`,
    },
    defaultOn: false,
  },
]

interface Extra {
  /** The start card was passed (challenges are locked from then on). */
  started: boolean
  /** Rotation challenge (default on). */
  rot: boolean
  /** Blur challenge (default off). */
  blur: boolean
  /** Slot picked in the bonus round (one attempt). */
  bonusPick?: number
}

function readExtra(extra: Record<string, unknown>): Extra {
  return {
    started: extra.started === true,
    rot: extra.rot !== false,
    blur: extra.blur === true,
    bonusPick: typeof extra.bonusPick === 'number' ? extra.bonusPick : undefined,
  }
}

const fill = (text: string, n: number | string) => text.replace('{n}', String(n))

export default function Ability({ day, round }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('ability', day, round)
  const game = useDailyGame('ability', day, answer.id, round)
  const seed = puzzleSeed(day, round)
  const candidates = useMemo(() => heroCandidates(lang), [lang])

  const ability = answer.abilities[variant('ability', seed, 'slot', answer.abilities.length)]
  const angle = ROTATIONS[variant('ability', seed, 'rot', ROTATIONS.length)]

  const extra = readExtra(game.state.extra)
  const solved = game.solved
  // Older saves (guesses made before the start card existed) count as started with what was saved.
  // Every puzzle (daily and extra rounds) starts with the start card, pre-filled with the
  // challenges picked last time, so they can be changed before the icon is seen.
  const started = solved || game.guesses.length > 0 || extra.started
  const challenges: ChallengeValues = { rot: extra.rot, blur: extra.blur }
  // Nothing is fetched before Start: the icon only exists once the challenges are locked.
  const glyphUrl = useBlobUrl(started ? asset(ability.icon) : null)
  const focusInput = useRef(false)
  const misses = solved ? game.guesses.length - 1 : game.guesses.length
  const blurPx = Math.max(0, BLUR_START - misses)
  const bonusDone = extra.bonusPick != null
  const bonusCorrect = extra.bonusPick === ability.slot

  const guessed = game.guesses.map((id) => getHero(id)).filter((h): h is Hero => !!h)
  const rows: GuessRow[] = guessed.map((h) => {
    const label = L(h.name)
    const other = h.name[lang === 'ru' ? 'en' : 'ru']
    return { id: h.id, label, icon: h.images.icon, correct: h.id === answer.id, meta: other && other !== label ? other : undefined }
  })
  const yesterday = day > 0 ? answerHero('ability', day - 1) : undefined

  // Share: one square per guess, then the challenges (chosen before the icon was seen, so they
  // are fair to claim) and the bonus result.
  const marks = guessed.map((h) => MARK_EMOJI[h.id === answer.id ? 'correct' : 'wrong'])
  const shareRows: string[] = []
  for (let i = 0; i < marks.length; i += SHARE_ROW) shareRows.push(marks.slice(i, i + SHARE_ROW).join(''))
  // Only challenges picked on the start card count: older saves may have switched blur on
  // after the icon was already visible.
  const claimed = extra.started === true
  const chosen = claimed ? CHALLENGES.filter((c) => challenges[c.key]) : []
  const shareExtra = [
    chosen.length ? `${L(TEXT.challenges)}: ${chosen.map((c) => `${c.emoji} ${L(c.name)}`).join(' · ')}` : '',
    bonusDone ? `${L(TEXT.bonusShare)}: ${bonusCorrect ? '✅' : '❌'}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const start = (picked: ChallengeValues) => {
    focusInput.current = true
    game.setExtra({ ...picked, started: true })
    writeJSON(keys.lastChallenges('ability'), picked)
  }

  // After Start, desktop players can type right away (the Start button is gone). Touch devices
  // keep the focus off the input so the on-screen keyboard doesn't cover the icon.
  useEffect(() => {
    if (!started || !focusInput.current) return
    focusInput.current = false
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      document.querySelector<HTMLInputElement>('.dd-mode .dd-search input')?.focus({ preventScroll: true })
    }
  }, [started])

  // Before solving the frame stays neutral (no hero tint, no ultimate ring) and the glyph
  // is drawn from a blob: URL so nothing in the DOM names the hero.
  const reveal = solved
  const frameStyle = {
    ...(reveal ? { '--hero': heroRgb(answer.color) } : {}),
  } as CSSProperties
  const glyphStyle = {
    backgroundImage: glyphUrl ? `url(${glyphUrl})` : undefined,
    '--dd-ability-rot': `${challenges.rot && !reveal ? angle : 0}deg`,
    '--dd-blur': `${challenges.blur && !reveal ? blurPx : 0}px`,
  } as CSSProperties

  return (
    <ModeShell
      round={round}
      mode="ability"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h2 className="dd-h3">{L(TEXT.title)}</h2>
          {!started ? (
            <>
              <p className="dd-muted">{L(TEXT.intro)}</p>
              <ChallengeGate challenges={CHALLENGES} initial={readJSON<ChallengeValues | null>(keys.lastChallenges('ability'), null) ?? challenges} onStart={start} />
            </>
          ) : (
            <>
              {!solved && <p className="dd-muted">{L(TEXT.sub)}</p>}
              <div
                className={`dd-ability dd-ability-clue${reveal && bonusDone && ability.slot === 4 ? ' dd-ability--ultimate' : ''}${reveal ? ' is-revealed' : ''}`}
                style={frameStyle}
              >
                <div
                  className={`dd-clue__image dd-ability-clue__glyph${challenges.blur && !reveal ? ' is-obscured' : ''}${glyphUrl ? ' is-loaded' : ''}`}
                  style={glyphStyle}
                  role="img"
                  aria-label={L(TEXT.glyph)}
                />
              </div>
              {!solved && (
                <ChallengeBadges challenges={CHALLENGES} values={challenges} locked>
                  {challenges.blur && <p className="dd-ability-blurnote">{blurPx > 0 ? fill(L(TEXT.blurNote), blurPx) : L(TEXT.blurGone)}</p>}
                </ChallengeBadges>
              )}
            </>
          )}
        </>
      }
      help={<AbilityHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {started && !solved && (
        <GuessInput candidates={candidates} excluded={game.guesses} onGuess={(id) => game.addGuess(id)} placeholder={t('placeholderHero')} />
      )}

      {solved && (
        <WinPanel
          round={round}
          mode="ability"
          day={day}
          tries={game.guesses.length}
          answerName={L(answer.name)}
          portrait={answer.images.card}
          background={answer.images.background}
          color={answer.color}
          answerCaption={answer.role ? L(answer.role) : undefined}
          shareRows={shareRows}
          shareExtra={shareExtra || undefined}
        >
          <ChallengeBadges challenges={CHALLENGES} values={claimed ? challenges : {}} showNone className="dd-ability-kept" />
          <Bonus
            answer={answer}
            ability={ability}
            glyphUrl={glyphUrl}
            pick={extra.bonusPick}
            onPick={(slot) => {
              if (extra.bonusPick == null) game.setExtra({ bonusPick: slot })
            }}
          />
        </WinPanel>
      )}

      <GuessList rows={rows} />
    </ModeShell>
  )
}

function Bonus({
  answer,
  ability,
  glyphUrl,
  pick,
  onPick,
}: {
  answer: Hero
  ability: HeroAbility
  glyphUrl: string | null
  pick: number | undefined
  onPick: (slot: number) => void
}) {
  const { t, L, lang } = useI18n()
  const done = pick != null
  const correct = pick === ability.slot
  const options = [...answer.abilities].sort((a, b) => a.slot - b.slot)
  const isUlt = ability.slot === 4

  return (
    <section className="dd-ability-bonus" aria-labelledby="dd-ability-bonus-q">
      <p className="dd-eyebrow">{t('bonusTitle')}</p>
      <div className="dd-ability-bonus__head">
        <span
          className={`dd-ability dd-ability-bonus__icon${done && isUlt ? ' dd-ability--ultimate' : ''}`}
          style={{ '--hero': heroRgb(answer.color) } as CSSProperties}
        >
          <span
            className="dd-ability-bonus__glyph"
            style={glyphUrl ? { backgroundImage: `url(${glyphUrl})` } : undefined}
            role="img"
            aria-label={done ? L(ability.name) : L(TEXT.glyph)}
          />
        </span>
        <div>
          <h3 className="dd-ability-bonus__q" id="dd-ability-bonus-q">
            {L(TEXT.bonusQ)}
          </h3>
          {!done && <p className="dd-ability-bonus__hint">{L(TEXT.bonusHint)}</p>}
        </div>
      </div>

      <div className="dd-ability-bonus__options">
        {options.map((a) => {
          const state = done ? (a.slot === ability.slot ? ' is-correct' : a.slot === pick ? ' is-wrong' : ' is-dim') : ''
          return (
            <button
              key={a.slot}
              type="button"
              className={`dd-btn dd-ability-bonus__opt${state}`}
              disabled={done}
              aria-pressed={done ? a.slot === pick : undefined}
              onClick={() => onPick(a.slot)}
            >
              {L(a.name)}
            </button>
          )
        })}
      </div>

      {done && (
        <div className="dd-ability-bonus__reveal" aria-live="polite">
          <span className={`dd-badge ${correct ? 'dd-badge--correct' : 'dd-badge--wrong'}`}>{correct ? t('correct') : t('wrong')}</span>
          <h4 className="dd-ability-bonus__name">{L(ability.name)}</h4>
          <p className="dd-ability-bonus__meta">
            <span className={`dd-badge ${isUlt ? 'dd-badge--gold' : 'dd-badge--hero'}`}>
              {isUlt
                ? L(TEXT.ultimate)
                : ability.alt && ability.altOf
                  ? `${fill(L(TEXT.slot), ability.altOf)}${ability.form ? ` · ${L(ability.form)}` : ''}`
                  : fill(L(TEXT.slot), ability.slot)}
            </span>
            {ability.cooldown != null && <span className="dd-badge dd-badge--muted">{fill(L(TEXT.cooldown), ability.cooldown.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 2 }))}</span>}
          </p>
          {ability.description && <p className="dd-ability-bonus__desc">{L(ability.description)}</p>}
        </div>
      )}
    </section>
  )
}

function AbilityHelp({ lang }: { lang: Lang }) {
  if (lang === 'en') {
    return (
      <>
        <p>Guess which Deadlock hero has today's ability. A new ability every day at midnight Moscow time (UTC+3).</p>
        <p>Type any hero. Wrong guesses are marked <b className="dd-c-wrong">red</b>, the right one <b className="dd-c-correct">green</b>. Guesses are unlimited.</p>
        <h3>Challenges</h3>
        <p>Before the puzzle starts you choose the challenges — before you see the icon. After you press <b>Start</b> they are locked until the next puzzle.</p>
        <ul>
          <li><b>Rotation</b> — on by default: the icon is turned 90°, 180° or 270°.</li>
          <li><b>Blur</b> — off by default: the icon starts blurred by {BLUR_START} px and sharpens by 1 px after every miss.</li>
        </ul>
        <p>Your challenges are shown with your result and added to the share text.</p>
        <h3>Bonus</h3>
        <p>After you find the hero, name the ability among the hero's abilities (alternate forms included, e.g. Silver's werewolf form). One attempt — then you see its slot and description.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай, какому герою Deadlock принадлежит сегодняшнее умение. Новое умение — каждый день в полночь по Москве (UTC+3).</p>
      <p>Вводи любых героев. Неверные попытки отмечаются <b className="dd-c-wrong">красным</b>, верная — <b className="dd-c-correct">зелёным</b>. Число попыток не ограничено.</p>
      <h3>Испытания</h3>
      <p>Испытания выбираются перед началом — до того, как ты увидишь иконку. После нажатия <b>«Начать»</b> их нельзя изменить до следующей загадки.</p>
      <ul>
        <li><b>Поворот</b> — включён по умолчанию: иконка повёрнута на 90°, 180° или 270°.</li>
        <li><b>Размытие</b> — выключено по умолчанию: иконка размыта на {BLUR_START} px и становится чётче на 1 px после каждой ошибки.</li>
      </ul>
      <p>Выбранные испытания показываются в итоге и попадают в текст «Поделиться».</p>
      <h3>Бонус</h3>
      <p>Когда угадаешь героя, назови это умение среди его умений (включая альтернативные облики, например облик оборотня у Сильвер). Одна попытка — после неё откроются слот и описание умения.</p>
    </>
  )
}

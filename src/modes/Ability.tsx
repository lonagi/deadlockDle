import '../styles/modes/ability.css'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Ability as HeroAbility, Hero } from '../data/types'
import { useI18n, type Lang, type Localized } from '../lib/i18n'
import { useDailyGame } from '../lib/game'
import { answerHero, getHero, variant } from '../lib/schedule'
import { heroCandidates } from '../lib/candidates'
import { asset, heroRgb } from '../lib/assets'
import { MARK_EMOJI } from '../lib/share'
import { ModeShell } from '../components/ModeShell'
import { GuessInput } from '../components/GuessInput'
import { GuessList, type GuessRow } from '../components/GuessList'
import { WinPanel } from '../components/WinPanel'
import type { ModeProps } from './registry'

/** Daily rotation of the icon (the "Rotation" challenge). */
const ROTATIONS = [90, 180, 270] as const
/** Starting blur of the "Blur" challenge, in px; drops by 1px per wrong guess. */
const BLUR_START = 6
/** Share text: guess squares per line. */
const SHARE_ROW = 10

const TEXT = {
  title: { ru: 'Какой герой обладает этим умением?', en: 'Which hero has this ability?' },
  sub: { ru: 'Введите любого героя, чтобы начать.', en: 'Type any hero to begin.' },
  glyph: { ru: 'Иконка умения', en: 'Ability icon' },
  challenges: { ru: 'Испытания', en: 'Challenges' },
  rotation: { ru: 'Поворот', en: 'Rotation' },
  blur: { ru: 'Размытие', en: 'Blur' },
  rotLocked: { ru: 'Поворот нельзя включить обратно', en: 'Rotation cannot be turned back on' },
  blurLocked: { ru: 'Размытие включается только до первой попытки', en: 'Blur can only be turned on before your first guess' },
  blurNote: { ru: 'Размытие {n} px — минус 1 px за каждую ошибку', en: 'Blur {n} px — 1 px less after every miss' },
  keptOn: { ru: 'Испытания до конца', en: 'Challenges kept on' },
  none: { ru: 'без испытаний', en: 'no challenges' },
  bonusQ: { ru: 'Как называется это умение?', en: 'Name this ability' },
  bonusHint: { ru: 'Одна попытка.', en: 'One attempt.' },
  ultimate: { ru: 'Ультимейт', en: 'Ultimate' },
  slot: { ru: 'Умение {n}', en: 'Ability {n}' },
  cooldown: { ru: 'Перезарядка: {n} с', en: 'Cooldown: {n}s' },
  bonusShare: { ru: 'Бонус', en: 'Bonus' },
} satisfies Record<string, Localized>

interface Extra {
  /** Rotation challenge (default on). Can be switched off any time, never back on. */
  rot: boolean
  /** Blur challenge (default off). Can be switched on only before the first guess. */
  blur: boolean
  /** Slot picked in the bonus round (one attempt). */
  bonusPick?: number
}

function readExtra(extra: Record<string, unknown>): Extra {
  return {
    rot: extra.rot !== false,
    blur: extra.blur === true,
    bonusPick: typeof extra.bonusPick === 'number' ? extra.bonusPick : undefined,
  }
}

/**
 * Loads an asset into a blob: URL so the clue's DOM never contains the asset path
 * (ability icons live under img/abilities/<hero-slug>/…, which would spoil the answer).
 * Falls back to the plain URL if the fetch fails.
 */
function useBlobUrl(src: string): string | null {
  const [loaded, setLoaded] = useState<{ src: string; url: string } | null>(null)
  useEffect(() => {
    if (!src) return
    let alive = true
    let made: string | null = null
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        if (!alive) return
        made = URL.createObjectURL(blob)
        setLoaded({ src, url: made })
      })
      .catch(() => {
        if (alive) setLoaded({ src, url: src })
      })
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [src])
  return loaded && loaded.src === src ? loaded.url : null
}

const fill = (text: string, n: number | string) => text.replace('{n}', String(n))

export default function Ability({ day }: ModeProps) {
  const { t, L, lang } = useI18n()
  const answer = answerHero('ability', day)
  const game = useDailyGame('ability', day, answer.id)
  const candidates = useMemo(() => heroCandidates(lang), [lang])

  const ability = answer.abilities[variant('ability', day, 'slot', answer.abilities.length)]
  const angle = ROTATIONS[variant('ability', day, 'rot', ROTATIONS.length)]
  const glyphUrl = useBlobUrl(asset(ability.icon))

  const extra = readExtra(game.state.extra)
  const solved = game.solved
  const started = game.guesses.length > 0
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

  // Share: one square per guess, then the challenges that stayed on and the bonus result.
  const marks = guessed.map((h) => MARK_EMOJI[h.id === answer.id ? 'correct' : 'wrong'])
  const shareRows: string[] = []
  for (let i = 0; i < marks.length; i += SHARE_ROW) shareRows.push(marks.slice(i, i + SHARE_ROW).join(''))
  // Only rotation counts as a challenge: it is on from the start. Blur is opt-in after the clue
  // has already been seen sharp, so it is just extra difficulty, never a share-text badge.
  const kept = [extra.rot && `🔄 ${L(TEXT.rotation).toLowerCase()}`].filter(Boolean)
  const shareExtra = [kept.length ? kept.join(' · ') : '', bonusDone ? `${L(TEXT.bonusShare)}: ${bonusCorrect ? '✅' : '❌'}` : '']
    .filter(Boolean)
    .join('\n')

  const setRot = (on: boolean) => {
    if (solved || on) return // one-way: off only
    game.setExtra({ rot: false })
  }
  const setBlur = (on: boolean) => {
    if (solved || (on && started)) return
    game.setExtra({ blur: on })
  }

  // Before solving the frame stays neutral (no hero tint, no ultimate ring) and the glyph
  // is drawn from a blob: URL so nothing in the DOM names the hero.
  const reveal = solved
  const frameStyle = {
    ...(reveal ? { '--hero': heroRgb(answer.color) } : {}),
  } as CSSProperties
  const glyphStyle = {
    backgroundImage: glyphUrl ? `url(${glyphUrl})` : undefined,
    '--dd-ability-rot': `${extra.rot && !reveal ? angle : 0}deg`,
    '--dd-blur': `${extra.blur && !reveal ? blurPx : 0}px`,
  } as CSSProperties

  return (
    <ModeShell
      mode="ability"
      day={day}
      stats={game.stats}
      prompt={
        <>
          <h1 className="dd-h3">{L(TEXT.title)}</h1>
          {!solved && <p className="dd-muted">{L(TEXT.sub)}</p>}
          <div
            className={`dd-ability dd-ability-clue${reveal && bonusDone && ability.slot === 4 ? ' dd-ability--ultimate' : ''}${reveal ? ' is-revealed' : ''}`}
            style={frameStyle}
          >
            <div
              className={`dd-clue__image dd-ability-clue__glyph${extra.blur && !reveal ? ' is-obscured' : ''}${glyphUrl ? ' is-loaded' : ''}`}
              style={glyphStyle}
              role="img"
              aria-label={L(TEXT.glyph)}
            />
          </div>
          {!solved && (
            <div className="dd-ability-switches" role="group" aria-label={L(TEXT.challenges)}>
              <span className="dd-label">{L(TEXT.challenges)}</span>
              <div className="dd-ability-switches__row">
                <Switch
                  label={L(TEXT.rotation)}
                  on={extra.rot}
                  disabled={!extra.rot}
                  title={!extra.rot ? L(TEXT.rotLocked) : undefined}
                  onChange={setRot}
                />
                <Switch
                  label={L(TEXT.blur)}
                  on={extra.blur}
                  disabled={!extra.blur && started}
                  title={!extra.blur && started ? L(TEXT.blurLocked) : undefined}
                  onChange={setBlur}
                />
              </div>
              {extra.blur && <p className="dd-ability-switches__note">{fill(L(TEXT.blurNote), blurPx)}</p>}
            </div>
          )}
        </>
      }
      help={<AbilityHelp lang={lang} />}
      yesterday={yesterday ? { label: t('yesterdayHero'), name: L(yesterday.name), icon: yesterday.images.icon } : undefined}
    >
      {!solved && <GuessInput candidates={candidates} excluded={game.guesses} onGuess={(id) => game.addGuess(id)} placeholder={t('placeholderHero')} />}

      {solved && (
        <WinPanel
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
          <p className="dd-ability-kept">
            <span className="dd-label">{L(TEXT.keptOn)}:</span>{' '}
            {kept.length ? (
              <>
                {extra.rot && <span className="dd-badge dd-badge--gold">🔄 {L(TEXT.rotation)}</span>}
              </>
            ) : (
              <span className="dd-badge dd-badge--muted">{L(TEXT.none)}</span>
            )}
          </p>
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

function Switch({
  label,
  on,
  disabled,
  title,
  onChange,
}: {
  label: string
  on: boolean
  disabled?: boolean
  title?: string
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`dd-ability-switch${on ? ' is-on' : ''}${disabled ? ' is-locked' : ''}`}
      aria-disabled={disabled || undefined}
      title={title}
      onClick={() => {
        if (!disabled) onChange(!on)
      }}
    >
      <span className="dd-ability-switch__track" aria-hidden="true">
        <span className="dd-ability-switch__thumb" />
      </span>
      <span className="dd-ability-switch__label">{label}</span>
    </button>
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
  const { t, L } = useI18n()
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
              {isUlt ? L(TEXT.ultimate) : fill(L(TEXT.slot), ability.slot)}
            </span>
            {ability.cooldown != null && <span className="dd-badge dd-badge--muted">{fill(L(TEXT.cooldown), ability.cooldown)}</span>}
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
        <ul>
          <li><b>Rotation</b> — on by default: the icon is turned 90°, 180° or 270°. You can switch it off any time, but not back on.</li>
          <li><b>Blur</b> — off by default. Turn it on before your first guess: the icon starts blurred by {BLUR_START} px and sharpens by 1 px after every miss.</li>
        </ul>
        <p>If you keep Rotation on until the end, it is added to your share text. Blur is just extra difficulty.</p>
        <h3>Bonus</h3>
        <p>After you find the hero, name the ability among the hero's four. One attempt — then you see its slot and description.</p>
      </>
    )
  }
  return (
    <>
      <p>Угадай, какому герою Deadlock принадлежит сегодняшнее умение. Новое умение — каждый день в полночь по Москве (UTC+3).</p>
      <p>Вводи любых героев. Неверные попытки отмечаются <b className="dd-c-wrong">красным</b>, верная — <b className="dd-c-correct">зелёным</b>. Число попыток не ограничено.</p>
      <h3>Испытания</h3>
      <ul>
        <li><b>Поворот</b> — включён по умолчанию: иконка повёрнута на 90°, 180° или 270°. Выключить можно в любой момент, но включить обратно — нельзя.</li>
        <li><b>Размытие</b> — выключено по умолчанию. Включи до первой попытки: иконка размыта на {BLUR_START} px и становится чётче на 1 px после каждой ошибки.</li>
      </ul>
      <p>Если «Поворот» остался включён до конца, это попадёт в текст «Поделиться». Размытие — просто дополнительная сложность.</p>
      <h3>Бонус</h3>
      <p>Когда угадаешь героя, назови это умение среди его четырёх. Одна попытка — после неё откроются слот и описание умения.</p>
    </>
  )
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { keys, readJSON, writeJSON } from './storage'

export type Lang = 'ru' | 'en'
export interface Localized {
  ru: string
  en: string
}

const dict = {
  tagline: { ru: 'Угадай героя Deadlock', en: 'Guess the Deadlock hero' },
  pickMode: { ru: 'Выбери режим — новые загадки каждый день', en: 'Pick a mode — new puzzles every day' },
  placeholderHero: { ru: 'Введите имя героя…', en: 'Type a hero name…' },
  placeholderItem: { ru: 'Введите название предмета…', en: 'Type an item name…' },
  guess: { ru: 'Угадать', en: 'Guess' },
  noResults: { ru: 'Ничего не найдено', en: 'No matches' },
  alreadyGuessed: { ru: 'Уже было', en: 'Already guessed' },
  yesterdayHero: { ru: 'Вчерашний герой', en: "Yesterday's hero" },
  yesterdayItem: { ru: 'Вчерашний предмет', en: "Yesterday's item" },
  nextIn: { ru: 'Следующая загадка через', en: 'Next puzzle in' },
  resetNote: { ru: 'Сброс в полночь по Москве (UTC+3)', en: 'Resets at midnight Moscow time (UTC+3)' },
  winTitle: { ru: 'Победа!', en: 'Victory!' },
  youGuessed: { ru: 'Вы угадали', en: 'You guessed' },
  share: { ru: 'Поделиться', en: 'Share' },
  copied: { ru: 'Скопировано в буфер обмена!', en: 'Copied to clipboard!' },
  copyFailed: { ru: 'Не удалось скопировать', en: 'Could not copy' },
  nextMode: { ru: 'Следующий режим', en: 'Next mode' },
  allDone: { ru: 'Все режимы на сегодня пройдены!', en: 'All modes done for today!' },
  backHome: { ru: 'Все режимы', en: 'All modes' },
  stats: { ru: 'Статистика', en: 'Statistics' },
  streak: { ru: 'Серия', en: 'Streak' },
  maxStreak: { ru: 'Лучшая серия', en: 'Best streak' },
  wins: { ru: 'Побед', en: 'Wins' },
  avgGuesses: { ru: 'Среднее попыток', en: 'Avg. guesses' },
  distribution: { ru: 'Попыток до победы', en: 'Guess distribution' },
  help: { ru: 'Как играть?', en: 'How to play?' },
  settings: { ru: 'Настройки', en: 'Settings' },
  language: { ru: 'Язык', en: 'Language' },
  close: { ru: 'Закрыть', en: 'Close' },
  hints: { ru: 'Подсказки', en: 'Clues' },
  reveal: { ru: 'Показать', en: 'Reveal' },
  hide: { ru: 'Скрыть', en: 'Hide' },
  guesses: { ru: 'Попытки', en: 'Guesses' },
  puzzle: { ru: 'Загадка', en: 'Puzzle' },
  solvedToday: { ru: 'Решено сегодня', en: 'Solved today' },
  disclaimer: {
    ru: 'Фанатский проект, не связан с Valve. Deadlock, герои и все игровые материалы — собственность Valve Corporation.',
    en: 'Fan project, not affiliated with Valve. Deadlock, its heroes and all game assets are property of Valve Corporation.',
  },
  dataCredit: { ru: 'Данные и изображения: deadlock-api.com и deadlock.wiki', en: 'Data & images: deadlock-api.com and deadlock.wiki' },
  sourceCode: { ru: 'Исходный код', en: 'Source code' },
  resetProgress: { ru: 'Сбросить прогресс', en: 'Reset progress' },
  resetConfirm: { ru: 'Удалить весь прогресс и статистику на этом устройстве?', en: 'Delete all progress and stats on this device?' },
  bonusTitle: { ru: 'Бонус', en: 'Bonus' },
  correct: { ru: 'Верно!', en: 'Correct!' },
  wrong: { ru: 'Неверно', en: 'Wrong' },
  play: { ru: 'Слушать', en: 'Play' },
  stop: { ru: 'Стоп', en: 'Stop' },
} satisfies Record<string, Localized>

export type DictKey = keyof typeof dict

function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`))
}

/** Russian plural: 1 попытка, 2 попытки, 5 попыток. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10
  const n100 = n % 100
  if (n10 === 1 && n100 !== 11) return one
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few
  return many
}

export function triesLabel(n: number, lang: Lang): string {
  if (lang === 'ru') return `${n} ${pluralRu(n, 'попытка', 'попытки', 'попыток')}`
  return `${n} ${n === 1 ? 'try' : 'tries'}`
}

/** "через N попытку/попытки/попыток" — accusative form for countdowns ("in N tries"). */
export function triesAfter(n: number, lang: Lang): string {
  if (lang === 'ru') return `через ${n} ${pluralRu(n, 'попытку', 'попытки', 'попыток')}`
  return `in ${n} ${n === 1 ? 'try' : 'tries'}`
}

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: DictKey, vars?: Record<string, string | number>) => string
  /** Pick the current language from a {ru, en} pair (falls back to the other language). */
  L: (text: Localized | undefined | null) => string
}

const I18nContext = createContext<I18nValue | null>(null)

interface Settings {
  lang?: Lang
}

function initialLang(): Lang {
  const stored = readJSON<Settings>(keys.settings(), {}).lang
  if (stored === 'ru' || stored === 'en') return stored
  if (typeof navigator !== 'undefined' && navigator.language && !navigator.language.toLowerCase().startsWith('ru')) {
    const ruish = ['uk', 'be', 'kk']
    if (!ruish.some((p) => navigator.language.toLowerCase().startsWith(p))) return 'en'
  }
  return 'ru'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = lang === 'ru' ? 'deadlockDle — угадай героя Deadlock' : 'deadlockDle — guess the Deadlock hero'
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    writeJSON(keys.settings(), { ...readJSON<Settings>(keys.settings(), {}), lang: next })
  }, [])

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => interpolate(dict[key][lang], vars),
      L: (text) => (text ? text[lang] || text[lang === 'ru' ? 'en' : 'ru'] || '' : ''),
    }),
    [lang, setLang],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>')
  return ctx
}

// Page copy for search engines and link previews, shared by the app (head tags, mode intros, "how to
// play" sections, FAQ) and scripts/prerender.mjs / scripts/og-images.mjs (static HTML, preview images).
// Node imports this file directly (type stripping): no runtime imports, erasable TS syntax only.
//
// Keep every claim true to the game (hint thresholds, challenges…) — the numbers mirror the modes.
import type { PageId, SeoLang } from './site.ts'

export interface PageCopy {
  /** Short page name: nav links, breadcrumbs, mode title. */
  name: string
  /** <title>, og:title — under ~60 characters, unique per page. */
  title: string
  /** Meta description, og:description — under ~160 characters. */
  description: string
  /** Visible H1 (home: first part; h1Accent is the cream second part). */
  h1: string
  h1Accent?: string
  /** One-sentence intro under the H1. */
  lead: string
  /** Mode card line on the home page (modes only). */
  card: string
  /** "How to play" section at the bottom of a mode page (modes only). */
  about: { heading: string; paragraphs: string[] }
}

type Copy = Record<PageId, Record<SeoLang, PageCopy>>

const NO_ABOUT = { heading: '', paragraphs: [] }

export const COPY: Copy = {
  home: {
    ru: {
      name: 'Главная',
      title: 'deadlockDle — угадай героя Deadlock каждый день',
      description:
        'Ежедневная игра по Deadlock (Дедлок) в стиле Loldle: угадай героя по свойствам, умению, цитате, голосу, арту и эмодзи. Бесплатно, без регистрации.',
      h1: 'Угадай героя Deadlock',
      h1Accent: 'каждый день.',
      lead: 'Свойства, умение, цитата, голос, арт и эмодзи — по ним нужно узнать героя дня. А ещё предмет из магазина. Загадка дня одна на всех, после неё можно играть сколько угодно.',
      card: '',
      about: NO_ABOUT,
    },
    en: {
      name: 'Home',
      title: 'deadlockDle — the daily Deadlock hero guessing game',
      description:
        'A Wordle-style daily game for Valve’s Deadlock, like Loldle: guess the hero from clues, an ability, a quote, a voice line, art or emoji. Free, no sign-up.',
      h1: 'Guess the Deadlock hero',
      h1Accent: 'every single day.',
      lead: 'Clues, an ability, a quote, a voice line, art and emoji — work out the hero of the day. Plus a shop item. The daily puzzle is the same for everyone; after it, play as long as you like.',
      card: '',
      about: NO_ABOUT,
    },
  },
  classic: {
    ru: {
      name: 'Классика',
      title: 'Классика — угадай героя Deadlock по свойствам | deadlockDle',
      description:
        'Угадай героя Deadlock дня: после каждой попытки видно, совпали ли пол, раса, оружие, урон, умения, ульта и обойма. Новая загадка каждый день.',
      h1: 'Классика',
      lead: 'Угадай героя Deadlock по свойствам: пол, раса, оружие, тип урона, умения, ульта и размер обоймы.',
      card: 'Подсказки с каждой попыткой',
      about: {
        heading: 'Как играть в Классику',
        paragraphs: [
          'Введи имя любого героя Deadlock. Игра сравнит его с загаданным по семи свойствам: зелёная плитка — совпадение, оранжевая — частичное, красная — мимо. Стрелка у обоймы показывает, больше или меньше патронов у ответа.',
          'Если герой не даётся, после 5, 9 и 13 попыток открываются подсказки: цитата героя, одно из его умений и фрагмент арта.',
          'Загадка дня одна для всех и меняется в полночь по Москве. После победы можно продолжать: дополнительные загадки бесконечны и не влияют на серию.',
        ],
      },
    },
    en: {
      name: 'Classic',
      title: 'Classic — guess the Deadlock hero from clues | deadlockDle',
      description:
        'Guess today’s Deadlock hero: every try shows whether gender, species, weapon, damage, abilities, ultimate and clip size match. A new puzzle every day.',
      h1: 'Classic',
      lead: 'Guess the Deadlock hero from their traits: gender, species, weapon, damage type, abilities, ultimate and clip size.',
      card: 'Get clues on every try',
      about: {
        heading: 'How to play Classic',
        paragraphs: [
          'Type any Deadlock hero. The game compares them with the answer on seven traits: green means a match, orange a partial match, red no match. The arrow on Clip tells you whether the answer has more or fewer bullets.',
          'Stuck? After 5, 9 and 13 guesses you unlock clues: one of the hero’s quotes, one of their abilities and a piece of their art.',
          'The daily puzzle is the same for everyone and changes at midnight Moscow time. After a win, keep going: extra puzzles are endless and do not affect your streak.',
        ],
      },
    },
  },
  ability: {
    ru: {
      name: 'Умение',
      title: 'Умение — угадай героя Deadlock по иконке умения | deadlockDle',
      description:
        'Узнай героя Deadlock по иконке одного из его умений. Испытания «Поворот» и «Размытие», а после победы бонус — назови само умение. Новая загадка каждый день.',
      h1: 'Умение',
      lead: 'Узнай героя Deadlock по иконке одного из его умений — ульты тоже в игре.',
      card: 'Одно умение — один герой',
      about: {
        heading: 'Как играть в «Умение»',
        paragraphs: [
          'Тебе показывают иконку умения, и нужно назвать героя, которому оно принадлежит. Попыток сколько угодно, но каждого героя можно назвать только один раз.',
          'Перед стартом выбираешь испытания: «Поворот» (включён сразу, можно убрать) поворачивает иконку на 90°, 180° или 270°, «Размытие» размывает её на 6 px, и с каждой ошибкой она становится чётче.',
          'После победы — бонусный вопрос: как называется само умение? На ответ одна попытка.',
        ],
      },
    },
    en: {
      name: 'Ability',
      title: 'Ability — guess the Deadlock hero from an icon | deadlockDle',
      description:
        'Name the Deadlock hero from one of their ability icons. Optional Rotation and Blur challenges, then a bonus round: name the ability itself. New puzzle daily.',
      h1: 'Ability',
      lead: 'Recognize the Deadlock hero from the icon of one of their abilities — ultimates included.',
      card: 'One ability, one hero',
      about: {
        heading: 'How to play Ability',
        paragraphs: [
          'You see an ability icon and have to name the hero it belongs to. Guesses are unlimited, but each hero can be named only once.',
          'Before you start, choose your challenges: Rotation (on by default, you can switch it off) turns the icon by 90°, 180° or 270°, Blur starts it 6 px blurred and sharpens it after every miss.',
          'After a win there is a bonus question: what is the ability called? You get one attempt.',
        ],
      },
    },
  },
  quote: {
    ru: {
      name: 'Цитата',
      title: 'Цитата — угадай героя Deadlock по реплике | deadlockDle',
      description:
        'Прочитай реплику из Deadlock и угадай, какой герой её говорит. После 4 попыток — тип героя, после 8 — озвучка. Больше 5000 реплик, новая загадка каждый день.',
      h1: 'Цитата',
      lead: 'Прочитай реплику героя Deadlock и угадай, кто её говорит.',
      card: 'Угадай, кто это сказал',
      about: {
        heading: 'Как играть в «Цитату»',
        paragraphs: [
          'Показывается одна реплика из игры — на английском, как она звучит в Deadlock. Угадай героя, который её произносит. Реплики выбираются из более чем пяти тысяч фраз всех героев.',
          'После 4 попыток открывается тип героя (мистик, стрелок, боец, поддержка или убийца), после 8 — озвучка реплики, если для неё есть запись из игры.',
        ],
      },
    },
    en: {
      name: 'Quote',
      title: 'Quote — guess the Deadlock hero from a voice line | deadlockDle',
      description:
        'Read a Deadlock voice line and guess which hero says it. The hero type unlocks after 4 tries, the voice-over after 8. 5,000+ lines, a new puzzle every day.',
      h1: 'Quote',
      lead: 'Read a line spoken by a Deadlock hero and guess who says it.',
      card: 'Guess who says it',
      about: {
        heading: 'How to play Quote',
        paragraphs: [
          'You get one line from the game, exactly as a Deadlock hero says it. Guess the hero. Lines are picked from more than five thousand phrases across every hero.',
          'After 4 guesses the hero type unlocks (Mystic, Marksman, Brawler, Support or Assassin), after 8 the voice-over of the line, when the game has a recording of it.',
        ],
      },
    },
  },
  voice: {
    ru: {
      name: 'Голос',
      title: 'Голос — угадай героя Deadlock по озвучке | deadlockDle',
      description:
        'Послушай фразу из Deadlock и узнай героя по голосу. После 4 попыток — текст реплики, после 8 — тип героя. Новая загадка каждый день, бесплатно.',
      h1: 'Голос',
      lead: 'Послушай реплику из игры и узнай героя Deadlock по голосу.',
      card: 'Узнай героя по голосу',
      about: {
        heading: 'Как играть в «Голос»',
        paragraphs: [
          'Нажми «Слушать» — прозвучит фраза одного из героев Deadlock. Узнай, кто говорит, и введи его имя. Громкость настраивается ползунком под плеером.',
          'После 4 попыток открывается текст реплики, после 8 — тип героя.',
        ],
      },
    },
    en: {
      name: 'Voice',
      title: 'Voice — guess the Deadlock hero by their voice | deadlockDle',
      description:
        'Listen to a Deadlock voice clip and name the hero. The transcript unlocks after 4 tries, the hero type after 8. A new puzzle every day, free to play.',
      h1: 'Voice',
      lead: 'Listen to a line from the game and recognize the Deadlock hero by their voice.',
      card: 'Recognize the voice',
      about: {
        heading: 'How to play Voice',
        paragraphs: [
          'Press play to hear a line spoken by a Deadlock hero. Work out who is talking and type their name. The slider under the player sets the volume.',
          'After 4 guesses the transcript of the line unlocks, after 8 the hero type.',
        ],
      },
    },
  },
  splash: {
    ru: {
      name: 'Арт',
      title: 'Арт — угадай героя Deadlock по фрагменту портрета | deadlockDle',
      description:
        'Угадай героя Deadlock по крошечному фрагменту портрета. Каждая ошибка отдаляет картинку. Есть испытание «Чёрно-белое». Новая загадка каждый день.',
      h1: 'Арт',
      lead: 'Угадай героя Deadlock по увеличенному фрагменту его портрета.',
      card: 'Угадай по фрагменту арта',
      about: {
        heading: 'Как играть в «Арт»',
        paragraphs: [
          'Сначала виден лишь маленький кусочек портрета героя. Каждая неверная попытка отдаляет изображение, а после 10 промахов портрет виден целиком.',
          'Портрет может быть обычным, раненым или торжествующим — как в игре. Для смелых есть испытание «Чёрно-белое»: цвет не появится до самой победы.',
        ],
      },
    },
    en: {
      name: 'Art',
      title: 'Art — guess the Deadlock hero from a portrait crop | deadlockDle',
      description:
        'Name the Deadlock hero from a tiny piece of their portrait. Every miss zooms the picture out. Optional black-and-white challenge. A new puzzle every day.',
      h1: 'Art',
      lead: 'Guess the Deadlock hero from a zoomed-in piece of their portrait.',
      card: 'Guess from a piece of art',
      about: {
        heading: 'How to play Art',
        paragraphs: [
          'At first you only see a small piece of the hero’s portrait. Every wrong guess zooms the picture out, and after 10 misses the whole portrait is visible.',
          'The portrait can be the hero’s normal, hurt or gloating picture from the game. For a harder run, turn on the black-and-white challenge: no color until you win.',
        ],
      },
    },
  },
  emoji: {
    ru: {
      name: 'Эмодзи',
      title: 'Эмодзи — угадай героя Deadlock по пяти эмодзи | deadlockDle',
      description:
        'Пять эмодзи описывают героя Deadlock: образ, роль, оружие, умение и ульту. Сначала открыты два, каждая ошибка открывает следующий. Новая загадка каждый день.',
      h1: 'Эмодзи',
      lead: 'Угадай героя Deadlock по пяти эмодзи: образ, роль, оружие, умение и ульта.',
      card: 'Герой в пяти эмодзи',
      about: {
        heading: 'Как играть в «Эмодзи»',
        paragraphs: [
          'Героя описывают пять эмодзи, и у каждого своя подпись: образ, роль, оружие, умение и ульта. В начале открыты первые два.',
          'Каждая неверная попытка открывает следующий эмодзи: оружие, потом умение, потом ульту. Под ролью и оружием написано, что они значат, а расшифровка их значков есть в справке.',
        ],
      },
    },
    en: {
      name: 'Emoji',
      title: 'Emoji — guess the Deadlock hero from five emoji | deadlockDle',
      description:
        'Five emoji describe a Deadlock hero: look, role, weapon, ability and ultimate. Two show at the start, each miss reveals the next. A new puzzle every day.',
      h1: 'Emoji',
      lead: 'Guess the Deadlock hero from five emoji: look, role, weapon, ability and ultimate.',
      card: 'A hero in five emoji',
      about: {
        heading: 'How to play Emoji',
        paragraphs: [
          'Five emoji describe the hero, each with its own caption: look, role, weapon, ability and ultimate. The first two are shown at the start.',
          'Every wrong guess reveals the next one: weapon, then ability, then ultimate. Role and weapon emoji have their meaning written underneath, and the help panel explains every symbol used for them.',
        ],
      },
    },
  },
  item: {
    ru: {
      name: 'Предмет',
      title: 'Предмет — угадай предмет из магазина Deadlock | deadlockDle',
      description:
        'Угадай предмет из магазина Deadlock по увеличенному чёрно-белому фрагменту картинки. Подсказки: категория, тир и тип предмета. Новая загадка каждый день.',
      h1: 'Предмет',
      lead: 'Угадай предмет из магазина Deadlock по фрагменту его картинки.',
      card: 'Угадай предмет из магазина',
      about: {
        heading: 'Как играть в «Предмет»',
        paragraphs: [
          'Показывается увеличенный чёрно-белый кусочек картинки предмета из магазина. Каждая ошибка отдаляет его, а после 3 неверных попыток появляется цвет — и с ним подсказка о категории.',
          'Каждая попытка сравнивается с ответом по категории (оружие, живучесть, духовность), тиру (от 1 до 5) и типу (активный или пассивный). Загадывают любой предмет из магазина Deadlock.',
        ],
      },
    },
    en: {
      name: 'Item',
      title: 'Item — guess the Deadlock shop item | deadlockDle',
      description:
        'Guess the Deadlock shop item from a zoomed-in, black-and-white piece of its picture. Clues: category, tier and type. A new puzzle every day.',
      h1: 'Item',
      lead: 'Guess the Deadlock shop item from a piece of its picture.',
      card: 'Guess the shop item',
      about: {
        heading: 'How to play Item',
        paragraphs: [
          'You see a zoomed-in, black-and-white piece of a shop item’s picture. Every miss zooms it out, and after 3 wrong guesses color appears — and with it a hint about the category.',
          'Every guess is compared with the answer on category (Weapon, Vitality, Spirit), tier (1 to 5) and type (active or passive). Any item from the Deadlock shop can be the answer.',
        ],
      },
    },
  },
}

export interface FaqEntry {
  q: string
  a: string
}

export const FAQ: Record<SeoLang, FaqEntry[]> = {
  ru: [
    {
      q: 'Что такое deadlockDle?',
      a: 'Бесплатная фанатская игра-викторина по Deadlock (Дедлок) от Valve — как Wordle или Loldle, только угадывать нужно героев и предметы Deadlock. Играть можно прямо в браузере, на компьютере и на телефоне.',
    },
    {
      q: 'Как играть?',
      a: 'Выбери режим и вводи имена героев (в «Предмете» — предметов). После каждой попытки игра подсказывает, насколько ты близко: в «Классике» плитки становятся зелёными, оранжевыми или красными, а в большинстве других режимов ошибки открывают подсказки.',
    },
    {
      q: 'Когда появляются новые загадки?',
      a: 'Каждый день в полночь по Москве (UTC+3). Загадка дня одна для всех игроков, так что результатом можно поделиться с друзьями.',
    },
    {
      q: 'Можно играть больше одной загадки в день?',
      a: 'Да. После победы появляется кнопка «Ещё загадка» — дополнительные загадки бесконечны и не влияют на серию. К загадке дня всегда можно вернуться.',
    },
    { q: 'Где хранится прогресс?', a: 'Только в твоём браузере (localStorage). Регистрации нет, сбросить прогресс можно в настройках.' },
    {
      q: 'Откуда данные?',
      a: 'Герои, умения, предметы и картинки — из deadlock-api.com, цитаты и озвучка — с deadlock.wiki. Данные обновляются раз в неделю.',
    },
  ],
  en: [
    {
      q: 'What is deadlockDle?',
      a: 'A free fan-made quiz for Valve’s Deadlock — like Wordle or Loldle, but you guess Deadlock heroes and items. It runs in the browser, on desktop and on phones.',
    },
    {
      q: 'How do I play?',
      a: 'Pick a mode and type hero names (item names in Item). After every guess the game tells you how close you are: in Classic the tiles turn green, orange or red, and in most other modes misses reveal clues.',
    },
    {
      q: 'When do new puzzles appear?',
      a: 'Every day at midnight Moscow time (UTC+3). The daily puzzle is the same for every player, so you can share your result with friends.',
    },
    {
      q: 'Can I play more than one puzzle a day?',
      a: 'Yes. After a win, “Another puzzle” appears — extra puzzles are endless and do not affect your streak. You can always go back to the daily one.',
    },
    { q: 'Where is my progress stored?', a: 'Only in your browser (localStorage). There is no sign-up; you can reset progress in the settings.' },
    {
      q: 'Where does the data come from?',
      a: 'Heroes, abilities, items and images come from deadlock-api.com, quotes and voice lines from deadlock.wiki. The data is refreshed weekly.',
    },
  ],
}

/** Strings of the prerendered static pages (the app has its own copies in components). */
export const UI: Record<SeoLang, Record<string, string>> = {
  ru: {
    modes: 'Режимы',
    modesTitle: 'Семь способов угадать',
    modesLead: 'В каждом режиме своя загадка дня. Решил — откроется «Ещё загадка», и можно продолжать сколько угодно.',
    faqEyebrow: 'Нужна помощь?',
    faqTitle: 'Частые вопросы',
    startClassic: 'Начать с Классики',
    heroMeta: 'Бесплатно · без регистрации · 7 режимов · новые загадки в 00:00 по Москве',
    dailyPuzzle: 'Загадка дня',
    loading: 'Загружаем загадку…',
    noscript: 'Чтобы играть, включите JavaScript в браузере.',
    otherModes: 'Другие режимы',
    footerAbout:
      'Ежедневные загадки по Deadlock: угадай героя по свойствам, умению, цитате, голосу, арту и эмодзи, а ещё предмет из магазина.',
    disclaimer: 'Фанатский проект, не связан с Valve. Deadlock, герои и все игровые материалы — собственность Valve Corporation.',
    project: 'Проект',
    data: 'Данные',
    sourceCode: 'Исходный код',
    reportBug: 'Сообщить об ошибке',
    bottomLine: 'Новые загадки каждый день в 00:00 по Москве',
  },
  en: {
    modes: 'Modes',
    modesTitle: 'Seven ways to guess',
    modesLead: 'Every mode has its own daily puzzle. Solve it and “Another puzzle” unlocks, so you can keep going.',
    faqEyebrow: 'Need help?',
    faqTitle: 'FAQ',
    startClassic: 'Start with Classic',
    heroMeta: 'Free · no sign-up · 7 modes · new puzzles at 00:00 Moscow time',
    dailyPuzzle: 'Daily puzzle',
    loading: 'Loading the puzzle…',
    noscript: 'Turn on JavaScript in your browser to play.',
    otherModes: 'Other modes',
    footerAbout: 'Daily Deadlock puzzles: guess the hero from clues, an ability, a quote, a voice line, art and emoji — plus a shop item.',
    disclaimer: 'Fan project, not affiliated with Valve. Deadlock, its heroes and all game assets are property of Valve Corporation.',
    project: 'Project',
    data: 'Data',
    sourceCode: 'Source code',
    reportBug: 'Report a bug',
    bottomLine: 'New puzzles every day at 00:00 Moscow time',
  },
}

export const NOT_FOUND_COPY: Record<SeoLang, { title: string; h1: string; text: string; home: string }> = {
  ru: { title: 'Страница не найдена — deadlockDle', h1: 'Страница не найдена', text: 'Такой страницы нет. Выбери режим:', home: 'Главная' },
  en: { title: 'Page not found — deadlockDle', h1: 'Page not found', text: 'There is no such page. Pick a mode:', home: 'Home' },
}

/**
 * Search-console ownership tokens (public by design). Paste the "content" value of the meta tag that
 * Google Search Console / Yandex.Webmaster give you; it is added to the Russian home page only.
 */
export const VERIFICATION = { google: '', yandex: '' }

/**
 * IndexNow key (public by design): tells Bing and Yandex about new or changed pages after a deploy
 * (scripts/indexnow.mjs). The same value is served as public/<key>.txt.
 */
export const INDEXNOW_KEY = '589d0d64d5039359ae703ae7ab652d9f'

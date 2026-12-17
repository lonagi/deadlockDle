# deadlockDle — Design System

Fan-made daily guessing game for Valve's **Deadlock**. The look follows
[deadlockmods.app](https://deadlockmods.app/ru) (the user's reference) plus the game's own UI:
warm near-black **flat** surfaces (`#110F0E` page, `#161412` cards, 1px `#262626` borders,
12px radius), a cream-gold primary (`#EFE0BE`), muted 13px sentence-case eyebrows, big left-aligned
display headlines and the Deadlock city art faded into the top of every page.

> **Redesign (Dec 2026).** The first version mixed in Deadlock-UI flourishes (paper grain, notched
> corners, glows, uppercase tracked labels, a full-page photo backdrop, Playfair Display). They are
> gone: the site now copies deadlockmods.app's composition 1:1 — text-link header with a cream CTA,
> landing hero with an "app preview" window, stat cards, tool-style mode cards, FAQ accordion,
> column footer. Where this document still mentions grain or notches, the tokens remain only for
> compatibility (`--dd-noise: none`, notch clip-paths were replaced by border-radius).

- Implementation: [`src/styles/theme.css`](../src/styles/theme.css) — plain CSS, framework-agnostic,
  every class prefixed `dd-`, every token prefixed `--dd-`.
- Fonts: `src/styles/fonts/` (bundled by Vite). Icons: `public/img/ui/`. Backgrounds and
  textures: `public/img/bg/`.
- **Never** use the Valve/Deadlock logo or the Deadlock Mod Manager logo/name. Our brand is the
  CSS wordmark **deadlock*Dle*** with an original sigil (section 5.2).

---

## 1. What we took from the references

### deadlockmods.app (studied HTML + `/assets/styles-*.css`, Tailwind v4 + shadcn tokens)

| Their token / detail | Value | How we use it |
| --- | --- | --- |
| `--background` (dark) | `hsl(20 9% 6%)` = `#110f0e` | `--dd-bg` |
| `--background-dark` | `hsl(20 10% 4%)` = `#0b0a09` | `--dd-bg-deep` |
| `--color-surface` / `-hover` | `#161412` / `#1e1b19` | `--dd-surface` / `--dd-surface-hover` |
| toast/popover bg | `#211d1b` | `--dd-surface-raised` |
| `--border`, `border-strong`, `border-hover` | `#262626`, `#2e2e2e`, `#3a3633` | same |
| `--foreground` | `hsl(38 65% 97%)` = `#fcf9f2` | `--dd-text` |
| `foreground-soft`, `foreground-subtle`, `muted-foreground` | `#e7e2da`, `#8a8580`, `#a3a3a3` | text scale |
| `--primary` (cream gold, also `theme-color`) | `hsl(42 60% 84%)` = `#efe0be`, hover `#f7edd5` | `--dd-primary` |
| `--secondary` / fg | `#2d2725` / `#d9b768` | `--dd-surface-secondary` / `--dd-gold-deep` |
| `dl-weapon/spirit/vitality/souls/gold/offwhite` | `#e58a00 #0df #0f9 #70f8c1 #ffed79 #ffefd7` | game colors (spirit updated to purple, see 2.2) |
| `--radius` | `.5rem`; cards `rounded-xl`, windows `rounded-2xl`, FAQ `10px` | radius scale |
| Fonts | **Geist Variable** (OFL) body; **Forevs Demo** display (demo licence) | Geist kept; Forevs replaced by **Playfair Display** |
| `.dl-grain:after` | SVG `feTurbulence` noise, `opacity .16`, `mix-blend-mode: overlay` | `--dd-noise`, `.dd-grain`, tiles, page |
| `.dl-notch` / `.dl-notch-sm` | `clip-path` 14px / 8px cut corners | `.dd-notch`, mode cards, badges, hints, clue frames |
| `.dl-label` | `10px`, uppercase, `letter-spacing .28em` | `.dd-label` |
| Eyebrow ("Мод недели") | `11px` bold uppercase `.4em` primary | `.dd-eyebrow` |
| Hero section | photo `opacity .4` + radial mask, gold radial glow `rgba(239,224,190,.10)`, left→right fade to bg | page backdrop (`body::before`) |
| Window shadow | `0 50px 120px -24px rgba(0,0,0,.75), 0 0 0 1px rgba(239,224,190,.05)` | `--dd-shadow-window` |
| Toast | `#211d1b`, `border white/10`, `rounded-xl`, `0 24px 48px -12px rgba(0,0,0,.7)`, progress bar | `.dd-toast` |
| Hover gloss | skewed gradient that sweeps across on hover (700ms) | `.dd-sweep`, mode cards |
| Randomizer page | per-hero `--hero` rgb var tints borders, gradients and an *italic* display hero name; mono tabular numbers in souls-green | `--hero`, `.dd-hero-name`, `.dd-num--souls` |
| Motion | `cubic-bezier(.16,1,.3,1)` entrances; `dl-rise`, `dl-pop-in`, `dl-check-in`, `dl-sweep`; slow occult rotation 240s; reduced-motion respected | section 7 |
| Breakpoints | Tailwind: 640 / 768 / 1024 / 1280 / 1536; container `max-w-7xl` + `px-6` | section 8 |

### Deadlock game assets (api.deadlock-api.com `/v1/assets/*`)

- `/v1/assets/colors` — official palette (185 named colors). Used values are listed in 2.2.
- `/v1/assets/icons` and `/v1/assets/images` — UI glyphs, build-tag icons, gun-type icons, paper
  textures, city art. Downloaded set: section 9.
- `/v1/assets/fonts` — the game ships **Radiance** (Valve UI sans), **Reaver** (serif),
  **Retail Demo / Retail Text Demo** (display/text serif), **Valve Oracle**, **Valve Pulp**,
  **Tetsubin Gothic**, plus OFL fonts **Jost**, Noto Sans JP/KR/SC/TC/Thai, Hahmlet, Black Han Sans,
  RocknRoll One. The proprietary ones are **not** redistributed. We self-host only OFL fonts.

---

## 2. Color

### 2.1 Base palette

| Token | Hex | Used for |
| --- | --- | --- |
| `--dd-bg` | `#110f0e` | Page background, modal base, primary-button text |
| `--dd-bg-deep` | `#0b0a09` | Inputs on focus, wells, avatar backgrounds, kbd |
| `--dd-surface` | `#161412` | Panels, cards, tiles (neutral), accordions |
| `--dd-surface-hover` | `#1e1b19` | Hovered card, selected autocomplete option, ghost-button hover |
| `--dd-surface-raised` | `#211d1b` | Dropdowns, toasts, tooltips |
| `--dd-surface-secondary` | `#2d2725` | Secondary buttons, footer top border |
| `--dd-border` | `#262626` | Default 1px borders |
| `--dd-border-strong` | `#2e2e2e` | Buttons, inputs, tiles |
| `--dd-border-hover` | `#3a3633` | Hovered borders, dashed empty tiles / locked hints |
| `--dd-hairline` | `rgba(255,255,255,.10)` | Borders of floating layers (dropdown, toast, modal) |
| `--dd-text` | `#fcf9f2` | Primary text |
| `--dd-text-soft` | `#e7e2da` | Emphasised secondary text, modal body |
| `--dd-text-muted` | `#a3a3a3` | Body copy, nav links (7.6:1 on bg) |
| `--dd-text-subtle` | `#8a8580` | Captions, placeholders, labels (5.2:1 on bg) |
| `--dd-offwhite` | `#ffefd7` | Deadlock `base_text`: hero names, tile values, wordmark |
| `--dd-primary` | `#efe0be` | Primary buttons, links, active states, focus ring, ornaments (14.6:1) |
| `--dd-primary-hover` | `#f7edd5` | Primary hover |
| `--dd-gold` | `#ffed79` | Streak, stars, ultimate frame |
| `--dd-gold-deep` | `#d9b768` | Secondary-button text, eyebrow alt |
| `--dd-brass` / `--dd-brass-dark` | `#c6a269` / `#92703c` | Progress bars, ornament gradients |

`*-rgb` companions (`--dd-primary-rgb: 239 224 190`, etc.) exist for alpha mixes:
`rgb(var(--dd-primary-rgb) / .35)`.

### 2.2 Deadlock game colors (official `/v1/assets/colors` names in brackets)

| Token | Hex | Meaning |
| --- | --- | --- |
| `--dd-weapon` / `-bright` | `#e58a00` / `#ff9900` | Weapon items/stats [`weapon_color`] |
| `--dd-vitality` / `-dark` | `#00ff99` / `#00a664` | Vitality items/stats [`armor_color`] |
| `--dd-spirit` / `-dark` | `#ce90ff` / `#8a55b3` | Spirit items/stats [`spirit_bright_color`, `spirit_color`] — the game moved spirit from cyan to purple; DMM still uses `#0df` |
| `--dd-souls` | `#70f8c1` | Souls currency, numbers, countdown [`soul_color`] |
| `--dd-teal` / `-bright` / `-deep` | `#009bb2` / `#00ddff` / `#245359` | Teal accent, info toasts [`tech_color_*`] |
| `--dd-amber` | `#ec9719` | [`courage_bright_color`] |
| `--dd-enemy` | `#ff410d` | Danger emphasis [`color_enemy`] |
| `--hero` | rgb triplet | Per-hero tint; set inline from `hero.colors.ui` / `colors.style` (e.g. `style="--hero: 201 60 38"`) |

### 2.3 Feedback (guess tiles)

Fills are dark enough for off-white text (WCAG AA ≥ 4.5:1 at the lightest point); a bright edge
color carries the hue for glow, borders and legend swatches.

| State | Fill (top → bottom) | Edge / glow | Text contrast |
| --- | --- | --- | --- |
| Correct | `#2b7047 → #1f5a38` [`deadlock_green_darker`] | `#69e799` [`deadlock_green`] | 5.3:1 |
| Partial | `#9a5e0c → #7a4a09` [courage] | `#ec9719` | 4.7:1 |
| Wrong | `#8f2424 → #6a1a1a` | `#d74949` [`debuff_color`] | 7.6:1 |
| Higher / lower | Wrong (or partial) fill + a large translucent double chevron behind the value | — | unchanged |

Color is never the only signal: arrows are shapes, the legend names the states, the share text
uses emoji, and `forced-colors` mode switches the borders to solid / dashed / dotted.

---

## 3. Typography

| Role | Family | Weight / style | Notes |
| --- | --- | --- | --- |
| Display (headlines, wordmark, hero names, mode titles, stat values) | **Piazzolla** as `DD Display` (OFL, variable; **Latin + Latin-ext only**) → Cyrillic falls back to `system-ui` bold (Segoe UI / SF Pro) | 700 | DMM uses *Forevs Demo* (OH no Type; demo licence = testing only, no Cyrillic), so on deadlockmods.app/ru the Russian headlines are the system bold sans and only Latin words are Forevs. We reproduce exactly that with a free face. Tracking `-0.02em` on the hero, leading `.94–1.1` |
| UI / body | **Geist** (OFL, variable 100–900; Latin, Latin-ext, Cyrillic) | 400 body, 500 nav/inputs, 600 buttons/labels, 700 eyebrows | Same as deadlockmods.app |
| Numbers | `ui-monospace, SFMono-Regular, Menlo, Consolas…` | 400–600, `tabular-nums` | Countdown, costs, stats (DMM uses system mono too) |

Font files: `src/styles/fonts/geist-*-wght-normal.woff2` and
`piazzolla-{latin,latin-ext}-opsz-wght.woff2` (Google Fonts) with `OFL-Geist.txt` and
`OFL-Piazzolla.txt`. Subsets are split with `unicode-range`.

Scale (tokens):

| Token | Size | Use |
| --- | --- | --- |
| `--dd-display-xl` | `clamp(46px, 4.9vw, 76px)` | Landing headline (`.dd-display`) |
| `--dd-display-lg` | `clamp(36px, 4.4vw, 56px)` | Page title (`.dd-h1`) |
| `--dd-display-md` | `clamp(32px, 3.6vw, 46px)` | Section title (`.dd-h2`) |
| `--dd-text-2xl` | 24px | `.dd-h3`, modal title |
| `--dd-text-lead` | 19px | Intro paragraph (`.dd-lead`, muted, max 38ch) |
| `--dd-text-base` | 16px | Body, inputs |
| `--dd-text-sm` / `-13` | 14 / 13px | Nav, compact buttons, toasts |
| `--dd-text-xs` | 12px | Meta, badges |
| `--dd-text-2xs` | 10px | `.dd-label` (uppercase, `.28em`), board headers |

Special styles: `.dd-eyebrow` (11px, 700, uppercase, `.4em`, primary), `.dd-section-title`
(gold left rule + uppercase), `.dd-hero-name` (italic display in `rgb(var(--hero))`),
`.dd-accent` (primary color span inside a headline — e.g. "Угадай героя <span class=dd-accent>Deadlock</span>").

---

## 4. Space, shape, depth

- **Spacing**: 4px grid — `--dd-space-{1,2,3,4,5,6,8,10,12,16,24}` = 4…96px.
- **Container**: `--dd-container` 1280px with 24px gutters (16px under 640px);
  `.dd-container--narrow` = 896px for the game column.
- **Header height**: 64px (56px under 640px).
- **Radii**: sm 4 · md 6 (tiles) · base 8 (buttons, inputs) · lg 10 (accordion, dropdown) ·
  xl 12 (cards, toasts) · 2xl 16 (modals, windows) · pill.
- **Notch**: `--dd-notch` 14px / `--dd-notch-sm` 8px clip-path corner cuts (top-left +
  bottom-right) — the signature Deadlock-ish shape for mode cards, hints, badges, clue frames.
- **Shadows**: `--dd-shadow-inset` (1px top highlight, on every panel/tile), `--dd-shadow-pop`
  (dropdowns/toasts), `--dd-shadow-card`, `--dd-shadow-window` (modals/win panel),
  `--dd-glow-primary` (active/unlocked), `--dd-ring` (focus halo on inputs).
- **Textures**: `--dd-noise` (inline SVG fractal noise; overlay blend, 12–16%),
  `public/img/bg/paper.webp` (shop-card paper, multiplied on item cards),
  `public/img/bg/smoke.webp` (modal background), `public/img/bg/skyline.webp` (footer silhouette
  mask), `public/img/bg/cityscape-bw.webp` (page photo), `slate.webp`, `speckle.webp`,
  `paper-wear.webp` (spare textures for stamped/worn effects).

---

## 5. Components (class recipes)

All examples are markup sketches; React should mirror the class names.

### 5.1 Page background

Flat `--dd-bg`. `Layout` renders `<div class="dd-page-art">` at the top of `<main>`: the city art
(`--dd-bg-image`, warmed with `sepia`) at 25% opacity, masked with
`radial-gradient(110% 90% at 80% 20%, #000 15%, transparent 70%)` and faded into the page colour —
the same treatment as deadlockmods.app's hero background.

### 5.2 Header + wordmark

```html
<header class="dd-header"><div class="dd-header__inner">
  <a class="dd-wordmark" href="…"><span class="dd-wordmark__sigil"></span>
    <span class="dd-wordmark__text">deadlock<em>Dle</em></span></a>
  <nav class="dd-header__nav"><a class="dd-nav-link" aria-current="page">Играть</a>…</nav>
  <div class="dd-header__actions">
    <div class="dd-lang-toggle"><button aria-pressed="true">RU</button><button aria-pressed="false">EN</button></div>
    <button class="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm" aria-label="Статистика"><span class="dd-icon dd-icon--graph"></span></button>
    <button class="dd-btn dd-btn--primary dd-btn--sm"><span class="dd-icon dd-icon--share"></span><span class="dd-btn__label">Поделиться</span></button>
  </div></div></header>
```

Static (not sticky), 64px, `--dd-bg` with a bottom border, like deadlockmods.app. The nav holds
the seven modes as text links (14px/500 muted, `aria-current` = filled), with a green check after
solved ones; on the right: a `RU ▾` language menu (`.dd-lang`), settings, and a cream
"Играть · <next unsolved mode>" button. Under 1100px the links move to a scrollable second row.
Wordmark = display 700 "deadlock" + "Dle" in primary; the sigil is an original CSS emblem.

### 5.3 Mode navigation

```html
<nav class="dd-nav-mode">
  <a class="dd-nav-mode__item is-active is-done" aria-current="page">
    <span class="dd-nav-mode__icon"><span class="dd-icon dd-icon--question"></span></span>
    <span class="dd-nav-mode__title">Классика</span>
    <span class="dd-nav-mode__desc">По атрибутам</span></a> …</nav>
```

Notched cards on `--dd-surface` with a faint gold top gradient. Hover: gold border at 45% +
gloss sweep. Active (`.is-active` / `aria-current="page"`): gold border 70%, raised surface, soft
gold glow. Solved today (`.is-done`): souls-green check pops in top-right.
`.dd-nav-mode--compact` = icon-only row (for the in-game header strip).
Suggested icons: Classic `question`, Ability `ultimate`/`eye`, Quote `book`, Item `souls`,
Splash `hero-grid`.

### 5.4 Panels & cards

- `.dd-panel` — surface + 1px border + `radius-xl` + inset highlight, 24px padding
  (16px on mobile). Variants: `--deep` (translucent well), `--glass` (blurred), `--window`
  (16px radius, big shadow), `--notch` (clip-path corners, hero-tinted border).
  `.dd-panel__header` = full-bleed header row with bottom hairline.
- `.dd-card` (+`__media`, `__body`) — bordered card whose media fades into the bg; hover border
  turns primary 60%.
- `.dd-stat` (+`__label`, `__value`, `__hint`) — statistic block: 13px muted label, 44px display
  number.
- `.dd-accordion` on `<details>` — FAQ / "How to play".

### 5.5 Guess input with autocomplete

```html
<div class="dd-search">
  <div class="dd-search__field">
    <span class="dd-icon dd-icon--search dd-search__icon" aria-hidden="true"></span>
    <input class="dd-input dd-input--search" role="combobox" aria-autocomplete="list"
           aria-expanded="true" aria-controls="hero-list" placeholder="Введите имя героя…">
    <ul class="dd-autocomplete" id="hero-list" role="listbox">
      <li class="dd-autocomplete__option" role="option" aria-selected="true" style="--hero: 32 146 174">
        <img class="dd-autocomplete__avatar" src="…/heroes/abrams/icon.webp" alt="">
        <span class="dd-autocomplete__name"><mark>Аб</mark>рамс</span>
        <span class="dd-autocomplete__meta">Abrams</span></li>
    </ul>
  </div>
  <button class="dd-btn dd-btn--primary dd-search__submit">Угадать</button>
</div>
```

52px input, deep translucent fill, inner shadow; focus = gold border 70% + 3px gold halo.
Invalid (`aria-invalid="true"` / `.is-invalid`) = red border + shake. Dropdown: raised surface,
hairline border, pop-in 180ms, max-height `min(22rem, 55vh)`; active option gets a 2px gold
bar on the left; matched characters in `<mark>` are gold; already-guessed heroes
`aria-disabled="true"` at 40% opacity. Show the other-language name in `__meta`
(RU UI → English name and vice-versa) so both spellings are searchable. `.dd-autocomplete__empty`
for "Ничего не найдено". On mobile the submit button drops below the field.

### 5.6 Guess board, tiles, arrows

```html
<div class="dd-board" style="--dd-cols: 8">
  <div class="dd-board__head"><span>Герой</span><span>Пол</span>…</div>
  <div class="dd-board__row is-new" style="--hero: 201 60 38">
    <div class="dd-tile dd-tile--hero"><img src="…/icon.webp" alt="Инфернус"></div>
    <div class="dd-tile dd-tile--correct is-revealing" style="--i: 1">Мужской</div>
    <div class="dd-tile dd-tile--partial is-revealing" style="--i: 2">Маг, Боец</div>
    <div class="dd-tile dd-tile--wrong dd-tile--up is-revealing" style="--i: 3">2024</div>
  </div>
</div>
```

- Tile: square `--dd-tile-size` = `clamp(60px, 9vw, 88px)` (64px on mobile), 6px radius,
  13px / 600 off-white text with a soft shadow, grain overlay, inset highlight.
- States `--correct`, `--partial`, `--wrong` (section 2.3), each with a matching outer glow.
- `--up` / `--down`: big translucent double chevron (`arrow-up-double.svg` /
  `arrow-down-double.svg`) behind the value — "the answer is higher / lower" (release date,
  complexity, health, etc.).
- `--hero`: portrait tile (first column), border + radial glow in `--hero`.
- `--empty`: dashed placeholder.
- Optional inside a tile: `<img class="dd-tile__icon">` (e.g. a category or gun icon) above the
  text, `<span class="dd-tile__small">` for secondary text.
- Header labels: 10px uppercase, `.14em`, subtle; gold hairline under the header.
- Newest guess goes **on top**; add `.is-new` to the row (rise-in) and `.is-revealing` +
  `--i` to each tile (staggered flip). The winning row gets `.is-win` (green pulse after the flip).
- Wide boards scroll horizontally inside `.dd-board` on small screens.
- Legend: `.dd-legend` with `.dd-legend__swatch--correct|partial|wrong` and
  `.dd-arrow-up` / `.dd-arrow-down` (inline glyphs that take `currentColor`).
- Other modes (ability / quote / item / splash) show wrong guesses as `.dd-guess-chip`
  (`--correct` / `--wrong`): avatar + name in a row.

### 5.7 Clues, hints, item & ability frames

- `.dd-clue` — notched deep panel with a soft gold glow at the top; holds `.dd-label`
  ("Кто это сказал?"), `.dd-clue__quote` (italic display, auto «» in RU / “” in EN via `:lang`),
  or `.dd-clue__image` (add `.is-obscured` and set `--dd-blur` to progressively unblur a splash /
  ability icon).
- `.dd-ability` (+`--ultimate`) — round brass-ringed frame for ability icons, background tinted with
  `--hero`; ultimate gets a gold ring + glow.
- `.dd-item` (`--weapon` | `--vitality` | `--spirit`) — shop-style card: category-colored
  "paper" (paper.webp multiplied), white game icon rendered as dark ink
  (`.dd-item__icon`), display-serif name, mono soul cost chip (`.dd-item__cost` with
  `.dd-icon--souls`). Matches the in-game shop look.
- `.dd-hints` / `.dd-hint` — notched hint buttons. `.is-locked`: dashed, subtle text, padlock icon,
  "через 3 попытки". `.is-unlocked`: gold glow + pop. Revealed content goes in `.dd-hint-reveal`.
- `.dd-progress` + `.dd-progress__bar` (`--dd-progress: 0…1`) — brass attempt/progress bar.

### 5.8 Buttons

`.dd-btn` (44px, 8px radius, 15px/600) and modifiers:

| Modifier | Look | Use |
| --- | --- | --- |
| `--primary` | cream-gold fill, dark text; hover lighter | Main CTA ("Угадать", "Поделиться") |
| (default) | surface + strong border | Neutral actions |
| `--secondary` | `#2d2725` fill, gold-deep text | Secondary CTA |
| `--outline` | transparent, gold 35% border, gold text | Tertiary |
| `--ghost` | text-only muted → hover surface | Toolbar / icon buttons |
| `--souls` | souls-green tint | Stats / streak actions |
| `--danger` | `#7f1d1d` | Reset progress |
| `--notch` | clip-path corners | Game-flavoured CTA |
| `--sm` 32px · `--lg` 52px · `--icon` square · `--block` full width | | |

All buttons: `translateY(1px)` on press, 2px gold focus outline with 2px offset, 45% opacity when
disabled.

### 5.9 Badges & pills

`.dd-badge` — 24px notched chip, tinted by `--dd-badge-rgb`: `--weapon`, `--vitality`, `--spirit`,
`--souls`, `--teal`, `--gold`, `--correct`, `--partial`, `--wrong`, `--hero`, `--muted`;
`--pill` (rounded), `--solid`. Put a category icon `<img>` or `.dd-icon` inside.
`.dd-pill` + `.dd-pill__tag` — DMM's "v2.4.0 — What's new" capsule (e.g. "№142 · Герой дня").

### 5.10 Modal

Native `<dialog class="dd-modal">` (use `showModal()`), or `.dd-modal-overlay > .dd-modal` if not
using `<dialog>`. 34rem wide, 16px radius, smoke texture + faint gold top gradient, window shadow;
backdrop `rgb(5 4 4 / .72)` + 4px blur. Parts: `__header` (sticky, blurred, display title
`__title`, `__close` with `.dd-icon--close`), `__body`, `__footer`. Enter: rise + scale + un-blur
380ms. Use for "Как играть", stats, settings, archive.

### 5.11 Toasts

`.dd-toaster` (fixed bottom-centre, `role="status" aria-live="polite"`) holding `.dd-toast`
(`--success` green / `--error` red / `--info` teal / `--souls`). Raised surface, hairline border,
xl radius, pop shadow, icon tinted by variant, 2px progress bar that shrinks over
`--dd-toast-ms` (default 3s). Add `.is-leaving` to animate out. Used for "Скопировано",
"Герой уже был", "Неизвестный герой".

### 5.12 Win panel / result

`.dd-win` (style `--hero`) — hero-tinted gradient card with `.dd-win__bg` (the hero's
`background.webp` art, masked at 35%), `.dd-win__portrait`, optional rotating
`.dd-win__starburst` (`img/ui/starburst.svg`), `.dd-hero-name`, attempt count in `.dd-eyebrow`,
`.dd-countdown` (`__time` in mono souls-green) "Следующий герой через 07:42:13", `.dd-streak`
and share button. `.dd-emoji-grid` for the share preview (🟩🟧🟥⬆️⬇️).

### 5.13 Misc

`.dd-divider` (+`__gem`) ornamental rule; `.dd-skeleton` loading shimmer; `.dd-tooltip`;
`.dd-kbd`; `.dd-footer` (skyline silhouette tinted brass rides on its top edge; `__legal` for
"Не связан с Valve…"); layout helpers `.dd-container`, `.dd-main`, `.dd-section`, `.dd-stack`,
`.dd-row`; `.dd-sr-only`, `.dd-hide-sm`, `.dd-show-sm`.

---

## 6. Icons

### 6.1 Using icons

- **Mono glyphs** (white SVG) → use as a CSS mask so they take `currentColor`:
  `<span class="dd-icon dd-icon--souls" aria-hidden="true"></span>` (predefined classes exist for
  every mono file below), or any file:
  `<span class="dd-icon" style={{'--icon': `url(${import.meta.env.BASE_URL}img/ui/x.svg)`}}/>`.
  Size = `1em` (`--lg` 24px, `--xl` 32px).
- **Colored icons** (category/build tags, complexity, stamps) → plain `<img>`.
- In JS/TSX always prefix public paths with `import.meta.env.BASE_URL`
  (e.g. `` `${import.meta.env.BASE_URL}img/ui/cat-weapon.svg` ``). In CSS write `url('/img/…')` —
  Vite rewrites it to `/deadlockDle/img/…` at build (verified).

### 6.2 Inventory (`public/img/ui/`) — sources under `https://assets-bucket.deadlock-api.com/assets-api-res/`

| File | Type | Source (icons/… or images/…) | Use |
| --- | --- | --- | --- |
| `cat-weapon.svg` `cat-vitality.svg` `cat-spirit.svg` | color | icons/builds/citadel_build_tag_{weapon,vitality,spirit}.svg | Item slot / damage type |
| `cat-*-stamp.webp` | color (grunge) | images/shop/catalog/catalog_shop_tab_icon_*.webp | Stamped category marks |
| `core-weapon.webp` `core-spirit.webp` | white grunge | images/hud/core/core_{weapon,spirit}_icon.webp | Decorative |
| `tag-healing/melee/mobility/utility/damage/debuff/crowd-control/headshots.svg` | color | icons/builds/citadel_build_tag_*.svg | Hero roles / playstyle tags |
| `complexity-1/2/3.svg` | color | icons/builds/citadel_build_tag_complexity_*.svg | Complexity attribute (4 → reuse 3 + "4") |
| `bullet-color.svg` | color | icons/properties/damage_bullet_color.svg | Bullet damage stat |
| `starburst.svg` | color | icons/post_game/starburst_team1.svg | Win decoration |
| `souls.svg` | mono | icons/hud/icons/icon_soul.svg | Souls / costs |
| `health.svg` `health-regen.svg` `bullet.svg` `spirit.svg` `melee.svg` `fire-rate.svg` `ammo.svg` `gun.svg` | mono | icons/icons/properties/*.svg | Stat attributes |
| `gun-{bow,laser,minigun,pistol,projectile,rifle,shotgun,smg}.svg` | mono | icons/heroes/guns/icon_*.svg | Weapon style |
| `ultimate.svg` `skull.svg` | mono | icons/hud/icons/ | Ability mode, losses |
| `lock.svg` `unlock.svg`(dark details, use as img) | mono | icons/upgrades/lock_icon.svg, icons/hud/unlock_icon.svg | Locked hints |
| `question.svg` `warning.svg` `info.svg` | mono | icons/hud/ping/ping_icon_{question,help}.svg, icons/icons/icon_info.svg | Help, errors |
| `check.svg` `x.svg` `close.svg` `not.svg` | mono | icons/icons/…, icons/control_icons/24px/x_close.svg | States, dialogs |
| `arrow-up(-double).svg` `arrow-down(-double).svg` | mono | icons/profile/{single,double}_{up,down}.svg | Higher/lower |
| `caret-up.svg` `caret-down.svg` `arrow-right.svg` | mono | icons/icons/… | Dropdowns, links |
| `calendar share copy refresh star star-outline search gear sound-on sound-off globe book graph hero-grid time-early time-mid time-late eye eye-off treasure infinite list` `.svg` | mono (sound-*, eye-off contain colored strokes) | icons/icons/…, icons/control_icons/24px/search.svg | UI chrome |
| `diagonal-stripes.svg` | mono | icons/textures/diagonal_stripes.svg | Hatched fill (disabled/locked) |

Backgrounds (`public/img/bg/`): `cityscape-bw.webp` (2560×1440, 95 KB, re-encoded from
images/main_menu/background_nyc_cityscape_bw.webp), `skyline.webp`
(main_menu/graphic_cityscape.webp), `smoke.webp` (main_menu/pick_screen/smoke_bg.webp),
`slate.webp` (1600×900, re-encoded main_menu/slate_texture.webp), `paper.webp` / `paper-wear.webp`
(shop/catalog/cards/shopitem_paper*01.webp), `speckle.webp`
(main_menu/text_speckle_mask_main.webp). Per-hero `background_image` art (already under
`public/img/heroes/<slug>/background.webp`) is the win-panel backdrop.

### 6.3 Attribute → icon mapping (no official role icons exist)

| `hero_type` | Icon | | `gun_tag` (EN) | Icon |
| --- | --- | --- | --- | --- |
| mystic | `cat-spirit.svg` | | Pistol, Heavy Hitter | `gun-pistol` |
| marksman | `tag-headshots.svg` | | Spreadshot, Shotgun, Close Range | `gun-shotgun` |
| brawler | `tag-melee.svg` | | Rapid Fire | `gun-smg` |
| healer | `tag-healing.svg` | | Burst Fire, Long Range | `gun-rifle` |
| assassin | `tag-damage.svg` | | Projectile | `gun-projectile` |
| | | | Heavy Artillery | `gun-minigun` |
| | | | Beam Weapon | `gun-laser` |
| | | | Bow, Crossbow | `gun-bow` |

Complexity 1–3 → `complexity-{n}.svg`; 4 → `complexity-3.svg` with a "4" overlay.

---

## 7. Motion

| Token | Value | Use |
| --- | --- | --- |
| `--dd-ease` | `cubic-bezier(.4,0,.2,1)` | Color/border transitions, 150ms (`--dd-dur-fast`) |
| `--dd-ease-out` | `cubic-bezier(.16,1,.3,1)` | Entrances, pops, flips (DMM's signature curve) |
| `--dd-ease-in-out` | `cubic-bezier(.65,0,.35,1)` | Sweeps, progress bars |
| `--dd-flip-dur` / `--dd-flip-stagger` | 550ms / 280ms (220ms on mobile) | Tile reveal |

Keyframes: `dd-rise` (12px up + fade, rows/sections), `dd-pop-in` (dropdowns, tooltips, unlocked
hint), `dd-fade-in`, `dd-check-in` (solved badge), `dd-sweep` (skeleton/gloss), `dd-rotate`
(sigil 240s, starburst 60s), **`dd-flip-in`** (tile: `rotateX(-92deg)` → overshoot `12deg` → 0,
opacity in by 45%), `dd-win-pulse` (correct tiles glow twice after the last flip),
`dd-shake` (invalid guess), `dd-modal-in` (rise + scale + un-blur), `dd-toast-in/out`,
`dd-toast-progress`.

Tile reveal recipe: render the new row on top with `.is-new`; each attribute tile gets
`.is-revealing` and `style="--i: <column>"` (hero portrait `--i: 0`). Total reveal ≈
`cols × 280ms + 550ms` (~2.5s for 8 columns) — disable the input until it finishes, then show the
win panel / toast. Do **not** re-animate old rows on reload: render them without `.is-revealing`.

`prefers-reduced-motion: reduce` collapses all animations/transitions to ~1ms and stops the
rotating ornaments.

---

## 8. Responsive rules

| Breakpoint | Rules |
| --- | --- |
| ≥ 1280 (xl) | Container 1280; game column `.dd-container--narrow` 896 |
| < 1024 (lg) | Header text nav hidden → menu button / mode strip |
| < 768 (md) | Panels 16px padding; mode grid 2 columns, descriptions hidden; tiles 64px, 6px gaps, 9px header labels, 10.4px tile text; board scrolls horizontally (`scroll-snap`); flip stagger 220ms |
| < 640 (sm) | Gutter 16px; header 56px; header button labels hidden (`.dd-btn__label`); search stacks (button full width); hints share rows; `.dd-hide-sm` / `.dd-show-sm` helpers |
| `hover: none` | Gloss sweeps disabled |

Mobile-first priorities: the guess input and the newest row must be visible without scrolling on
a 375×667 screen — keep the hero intro short on game pages.

---

## 9. Accessibility checklist

- Text contrast: all text tokens ≥ 4.5:1 on `--dd-bg`; tile fills ≥ 4.5:1 with off-white text.
- Focus: global 2px `--dd-primary` outline with 2px offset (`:focus-visible`); inputs add a gold
  halo.
- Combobox: `role="combobox"` + `aria-expanded` + `aria-controls` + `aria-activedescendant`,
  options `role="option"` / `aria-selected`.
- Each tile should carry an accessible label, e.g. `aria-label="Релиз: 2024 — неверно, ответ позже"`.
- Toaster is `aria-live="polite"`; modals use `<dialog>` focus trapping.
- `lang` attribute must switch (`ru` / `en`) with the UI language so quotes, hyphenation and
  screen readers behave.

---

## 10. Base URL / build notes

- Vite `base` is `/deadlockDle/` (GitHub Pages). Fonts are imported relatively from
  `theme.css` → hashed into `/deadlockDle/assets/`. Public images referenced in CSS as
  `url('/img/…')` are rewritten to `/deadlockDle/img/…` (checked with a test build, including the
  `--dd-bg-image` custom property).
- In TSX never hard-code `/img/...`; use `import.meta.env.BASE_URL + 'img/...'`.
- `theme.css` must be imported before app styles (already done in `src/main.tsx`).

## 11. Legal

Fan project; not affiliated with Valve. Game art, icons and colors come from the community
Deadlock API asset mirror and remain Valve's property — credit in the footer
("Deadlock и связанные материалы — товарные знаки Valve Corporation"). Fonts are SIL OFL 1.1
(licences next to the font files). Do not ship proprietary game fonts (Radiance, Reaver, Retail,
Valve Oracle/Pulp) or the demo-licensed Forevs.

#!/usr/bin/env node
// deadlockDle — wiki data fetcher.
//
// Collects wiki-sourced hero metadata (infobox fields, lore species categories),
// EVERY usable voice-line quote and the voice-line audio for every playable Deadlock hero.
//
//   node scripts/fetch-wiki.mjs              # incremental (skips audio already on disk)
//   node scripts/fetch-wiki.mjs --force      # re-download every local audio file
//   node scripts/fetch-wiki.mjs --no-audio   # quotes + audio URLs/sizes only, keep public/audio as is
//
// Outputs:
//   data/raw/wiki-heroes.json
//   public/audio/heroes/<slug>/<hash>.mp3   (<hash> = first 10 hex chars of sha1(wiki file name))
//
// Audio policy: every quote whose wiki file exists gets its CDN URL (audioUrl) and size. If all
// voiced lines together fit in AUDIO_BUDGET_BYTES, every file is stored locally; otherwise up to
// LOCAL_AUDIO_PER_HERO lines per hero are stored locally (English, non-leaking, short first) and the
// rest are played from the wiki CDN (build-data ships audioUrl for them).
//
// Sources:
//   - https://api.deadlock-api.com/v1/assets/heroes   (playable hero list, names)
//   - https://api.deadlock-api.com/v1/assets/items    (ability names, for spoiler detection)
//   - https://deadlock.wiki/api.php                   (MediaWiki API, CC BY-NC-SA wiki content)
//
// Only Node built-ins are used (Node >= 20: global fetch).

import { mkdir, readFile, writeFile, stat, readdir, unlink, rename, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_JSON = path.join(ROOT, 'data', 'raw', 'wiki-heroes.json');
const AUDIO_DIR = path.join(ROOT, 'public', 'audio', 'heroes');

const USER_AGENT = 'deadlockDle-data-fetcher/0.1';
const API_BASE = 'https://api.deadlock-api.com/v1/assets';
const WIKI_API = 'https://deadlock.wiki/api.php';
const WIKI_BASE = 'https://deadlock.wiki';

const MAX_CONCURRENCY = 6;
/** All voiced lines are stored locally if together they are at most this big... */
const AUDIO_BUDGET_BYTES = 150 * 1024 * 1024;
/** ...otherwise this many lines per hero are stored locally and the rest stream from the wiki CDN. */
const LOCAL_AUDIO_PER_HERO = 15;
const MAX_AUDIO_BYTES = 400 * 1024; // never store a bigger file locally
const PREFERRED_AUDIO_BYTES = 250 * 1024;
/** Only these hosts may appear in audioUrl (build-data checks the same). */
const AUDIO_URL_RE = /^https:\/\/cdn\.deadlock\.wiki\/[^\s"'<>?#\\]+\.mp3$/i;

const FORCE = process.argv.includes('--force');
const NO_AUDIO = process.argv.includes('--no-audio');
const VERBOSE = process.argv.includes('--verbose');

// Wiki categories on "<Hero>/Lore" pages that describe what a character *is*.
// These are real wiki categories (see Category:Humans etc.); nothing is
// inferred from prose. Heroes without one of these get species: null.
const SPECIES_CATEGORIES = {
  Humans: 'Human',
  Ixians: 'Ixian',
  Undead: 'Undead',
  'Lore:Undead': 'Undead',
  Vampires: 'Vampire',
  Gods: 'God',
};

// Ordering / priority of quote contexts (lower = preferred). Mechanical pings
// (ability ready/cooldown, item use, reminders, efforts, pain) are never used.
const CONTEXT_PRIORITY = {
  featured: 0,
  select: 1,
  upgrade: 2,
  unselect: 3,
  pregame: 4,
  kill: 5,
  killstreak: 6,
  postgame: 7,
  respawn: 8,
  situational: 9,
};

// Words in hero names that are too generic to count as a name leak on their own.
const GENERIC_NAME_WORDS = new Set(['the', 'lady', 'nurse', 'king', 'rat', 'grey', 'and', '&']);

// Extra spoiler terms that the wiki infobox does not expose as a field. These
// are ONLY used to flag quotes (nameLeak), never emitted as hero data.
// hero_krill: Mo's full name, see the lead of https://deadlock.wiki/Mo_%26_Krill
const EXTRA_LEAK_TERMS = {
  hero_krill: ['Maurice'],
};

// Very common Spanish words, used to detect "<Spanish line> (<English translation>)".
const SPANISH_HINT = /[¡¿ñáéíóú]|\b(?:que|los|las|mis|estoy|será|siento|tienes|nadie|apenas|tal vez|vamos|amigos|aquí|para|pero|muy|hola|gracias|dios|mío|ay)\b/i;
const JAPANESE_SCRIPT = /[぀-ヿ一-鿿]/;

// ---------------------------------------------------------------------------
// HTTP helpers: global concurrency limit + retry with backoff
// ---------------------------------------------------------------------------

let active = 0;
const waiters = [];
async function acquire() {
  if (active < MAX_CONCURRENCY) {
    active++;
    return;
  }
  await new Promise((resolve) => waiters.push(resolve));
  active++;
}
function release() {
  active--;
  const next = waiters.shift();
  if (next) next();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpGet(url, { attempts = 6, accept } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < attempts; attempt++) {
    await acquire();
    let res;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, ...(accept ? { Accept: accept } : {}) },
        redirect: 'follow',
      });
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
        await res.arrayBuffer().catch(() => {});
        release();
        const wait = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(30000, 800 * 2 ** attempt) + Math.random() * 400;
        await sleep(wait);
        continue;
      }
      if (!res.ok) {
        await res.arrayBuffer().catch(() => {});
        release();
        throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { fatal: true });
      }
      const buf = Buffer.from(await res.arrayBuffer());
      release();
      return { buf, headers: res.headers };
    } catch (err) {
      if (err.fatal) throw err;
      release();
      lastErr = err;
      await sleep(Math.min(30000, 800 * 2 ** attempt) + Math.random() * 400);
    }
  }
  throw lastErr;
}

async function getJson(url) {
  const { buf } = await httpGet(url, { accept: 'application/json' });
  return JSON.parse(buf.toString('utf8'));
}

function wikiUrl(params) {
  const u = new URL(WIKI_API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}

async function wikiParseWikitext(title) {
  const j = await getJson(wikiUrl({ action: 'parse', page: title, prop: 'wikitext', redirects: '1' }));
  if (j.error) return null;
  return { title: j.parse.title, wikitext: j.parse.wikitext };
}

async function mapLimit(items, fn) {
  // Concurrency is already capped globally in httpGet; this just runs all.
  return Promise.all(items.map((item, i) => fn(item, i)));
}

// ---------------------------------------------------------------------------
// Wikitext helpers
// ---------------------------------------------------------------------------

/** Find all top-level occurrences of {{<name> ...}} (balanced braces). */
function findTemplates(text, nameTest) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('{{', i);
    if (start < 0) break;
    const end = matchBraces(text, start);
    if (end < 0) break;
    const inner = text.slice(start + 2, end - 2);
    const parts = splitTopLevel(inner, '|');
    const name = parts[0].trim();
    if (nameTest(name)) {
      out.push({ name, parts: parts.slice(1), raw: text.slice(start, end), start, end });
      i = end;
    } else {
      // Descend into nested templates as well.
      i = start + 2;
    }
  }
  return out;
}

/** Given index of "{{", return index just after the matching "}}" (or -1). */
function matchBraces(text, start) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    if (text.startsWith('{{', i)) {
      depth++;
      i += 2;
    } else if (text.startsWith('}}', i)) {
      depth--;
      i += 2;
      if (depth === 0) return i;
    } else {
      i++;
    }
  }
  return -1;
}

/** Split on a separator at nesting depth 0 for {{ }} and [[ ]]. */
function splitTopLevel(s, sep) {
  const parts = [];
  let depthT = 0;
  let depthL = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith('{{', i)) { depthT++; cur += '{{'; i++; continue; }
    if (s.startsWith('}}', i) && depthT > 0) { depthT--; cur += '}}'; i++; continue; }
    if (s.startsWith('[[', i)) { depthL++; cur += '[['; i++; continue; }
    if (s.startsWith(']]', i) && depthL > 0) { depthL--; cur += ']]'; i++; continue; }
    if (s[i] === sep && depthT === 0 && depthL === 0) { parts.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}

/** Convert template parts into {positional: [...], named: {...}} (MediaWiki rules). */
function templateParams(parts) {
  const positional = [];
  const named = {};
  let pos = 1;
  for (const p of parts) {
    const m = p.match(/^\s*([A-Za-z0-9_\- ]+?)\s*=([\s\S]*)$/);
    if (m && !m[1].includes('{') && !m[1].includes('[')) {
      named[m[1].trim()] = m[2].trim();
    } else {
      named[String(pos)] = p.trim();
      positional.push(p.trim());
      pos++;
    }
  }
  return { positional, named };
}

const ICON_TEMPLATES = /^(HeroIcon|AbilityIcon|ItemIcon|PageRef|Icon|ItemRef|Ref)$/i;

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#91;/g, '[')
    .replace(/&#93;/g, ']')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

/** Strip wiki markup down to plain text. */
function cleanWiki(input) {
  if (input == null) return '';
  let s = String(input);
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<ref[^>]*\/>/gi, '');
  s = s.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  // Templates: keep the label of icon/link templates, drop everything else.
  for (let guard = 0; guard < 20 && s.includes('{{'); guard++) {
    const before = s;
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => {
      const parts = inner.split('|');
      const name = parts[0].trim();
      if (ICON_TEMPLATES.test(name)) {
        const pos = parts.slice(1).filter((p) => !/^\s*[\w-]+\s*=/.test(p));
        return pos[0] ? pos[0].trim() : '';
      }
      return '';
    });
    if (s === before) break;
  }
  s = s.replace(/\[\[(?:File|Image|Media):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, (_, label) => label.replace(/#.*$/, (m) => (label.startsWith('#') ? m.slice(1) : '')));
  s = s.replace(/\[(?:https?:)?\/\/[^\s\]]+\s+([^\]]+)\]/g, '$1');
  s = s.replace(/\[(?:https?:)?\/\/[^\s\]]+\]/g, '');
  s = s.replace(/'{2,}/g, '');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  s = s.replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  return s;
}

const oneLine = (s) => s.replace(/\s*\n\s*/g, ' ').trim();

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function parseDate(raw) {
  if (!raw) return null;
  const s = raw.trim();
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)));
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
  }
  m = s.match(/(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m[2].toLowerCase().slice(0, 3)));
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  return null;
}

function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normFileName(f) {
  // MediaWiki: first letter upper-case, spaces == underscores.
  const s = f.trim().replace(/_/g, ' ').replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function normText(t) {
  return t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// ---------------------------------------------------------------------------
// Infobox + featured quote
// ---------------------------------------------------------------------------

function parseInfobox(wikitext) {
  const [tpl] = findTemplates(wikitext, (n) => /^Infobox hero$/i.test(n));
  if (!tpl) return null;
  const { named } = templateParams(tpl.parts);
  return named;
}

function parseFeaturedQuote(wikitext) {
  const [tpl] = findTemplates(wikitext, (n) => /^Quotation$/i.test(n));
  if (!tpl) return null;
  const { named } = templateParams(tpl.parts);
  const text = oneLine(cleanWiki(named['2'] || ''));
  const file = (named['4'] || '').trim();
  if (!text) return null;
  return {
    text,
    speaker: named['1'] ? oneLine(cleanWiki(named['1'])) : null,
    audioFile: file ? normFileName(file) : null,
  };
}

// ---------------------------------------------------------------------------
// Voice lines page parser
// ---------------------------------------------------------------------------

/**
 * Walk the "<Hero>/Voice lines" page and return every audio line together with
 * its section path, row context and (for non-English lines) translation.
 */
function parseVoiceLines(wikitext) {
  const lines = wikitext.split('\n');
  const headings = ['', '', '', '', '', '']; // index by heading level
  const out = [];

  let inTable = false;
  let hasTranslation = false;
  let rowContext = null; // persists across rows (rowspan)
  let rowAudios = []; // audio entries in current row
  let rowHadCell = false;

  const pushCell = (cellRaw) => {
    const cell = cellRaw.replace(/^\s*(?:(?:rowspan|colspan|style|class)\s*=\s*"[^"]*"\s*)+\|/i, '').trim();
    const audios = findTemplates(cell, (n) => /^Audio link$/i.test(n));
    if (audios.length) {
      for (const a of audios) {
        const params = a.parts.map((p) => p.trim()); // positional only
        const file = params[0] || '';
        const text = params[1] || '';
        if (!/\.(mp3|ogg|wav)$/i.test(file)) continue;
        const entry = {
          h2: headings[2],
          h3: headings[3],
          h4: headings[4],
          context: rowContext,
          file: normFileName(file),
          rawText: text,
          translation: null,
        };
        out.push(entry);
        rowAudios.push(entry);
      }
      rowHadCell = true;
      return;
    }
    const plain = oneLine(cleanWiki(cell));
    if (rowAudios.length && hasTranslation) {
      // Cell after an audio cell in a table with a Translation column.
      for (const a of rowAudios) if (!a.translation) a.translation = plain;
    } else if (!rowAudios.length) {
      rowContext = plain || rowContext;
    }
    rowHadCell = true;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const h = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
    if (h) {
      const level = h[1].length;
      headings[level] = oneLine(cleanWiki(h[2]));
      for (let l = level + 1; l < headings.length; l++) headings[l] = '';
      inTable = false;
      continue;
    }
    if (/^\s*\{\|/.test(line)) {
      inTable = true;
      hasTranslation = false;
      rowContext = null;
      rowAudios = [];
      rowHadCell = false;
      continue;
    }
    if (!inTable) {
      // Audio links outside tables (rare): keep with heading context.
      if (line.includes('{{Audio link')) {
        rowAudios = [];
        pushCell(line);
        rowAudios = [];
      }
      continue;
    }
    if (/^\s*\|\}/.test(line)) {
      inTable = false;
      continue;
    }
    if (/^\s*\|-/.test(line)) {
      rowAudios = [];
      rowHadCell = false;
      continue;
    }
    if (/^\s*!/.test(line)) {
      if (/translation/i.test(line)) hasTranslation = true;
      continue;
    }
    if (/^\s*\|\+/.test(line)) continue; // caption
    if (/^\s*\|/.test(line)) {
      const body = line.replace(/^\s*\|/, '');
      for (const cell of splitTopLevelDouble(body)) pushCell(cell);
      continue;
    }
    // Continuation line inside a cell (e.g. a second Audio link on its own line).
    if (line.includes('{{Audio link')) {
      pushCell(line);
    } else if (line.trim() && rowAudios.length && hasTranslation) {
      const plain = oneLine(cleanWiki(line));
      for (const a of rowAudios) if (a.translation != null && plain) a.translation = `${a.translation} ${plain}`.trim();
    }
  }
  return out;
}

/** Split a table row body on "||" at top level. */
function splitTopLevelDouble(body) {
  const parts = [];
  let depthT = 0;
  let depthL = 0;
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    if (body.startsWith('{{', i)) { depthT++; cur += '{{'; i++; continue; }
    if (body.startsWith('}}', i) && depthT > 0) { depthT--; cur += '}}'; i++; continue; }
    if (body.startsWith('[[', i)) { depthL++; cur += '[['; i++; continue; }
    if (body.startsWith(']]', i) && depthL > 0) { depthL--; cur += ']]'; i++; continue; }
    if (body.startsWith('||', i) && depthT === 0 && depthL === 0) { parts.push(cur); cur = ''; i++; continue; }
    cur += body[i];
  }
  parts.push(cur);
  return parts;
}

/** Map a parsed voice line to a quote context, or null to exclude it. */
function classifyLine(l) {
  const h2 = l.h2.toLowerCase();
  const h3 = l.h3.toLowerCase();
  const ctx = (l.context || '').toLowerCase();
  if (h2 === 'select') return 'select';
  if (h2 === 'unselect') return 'unselect';
  if (h2 === 'abilities') return /upgrade/.test(ctx) ? 'upgrade' : null;
  if (h2 === 'generic voice lines') {
    if (h3 === 'kill enemy hero') return /assist/.test(ctx) ? null : 'kill';
    if (h3 === 'killstreak') return 'killstreak';
    if (h3 === 'situational') return 'situational';
    if (h3 === 'respawn') return 'respawn';
    return null; // Items, Reminders, Efforts, Pain
  }
  if (h2 === 'generic pings') {
    if (h3 === 'pre-game') return 'pregame';
    if (h3 === 'post-game' || h3 === 'good game') return 'postgame';
    return null;
  }
  // Conversations, Hero-Specific, Other Characters, Removed/Unused, ...
  return null;
}

// ---------------------------------------------------------------------------
// Leak detection
// ---------------------------------------------------------------------------

function buildLeakMatchers(hero, codenames, abilityNames) {
  const name = [];
  const seen = new Set();
  const add = (list, term, caseSensitive) => {
    const t = term.trim();
    if (!t) return;
    const key = `${t.toLowerCase()}|${caseSensitive}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ term: t, re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(t)}(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu') });
  };
  add(name, hero.name, false);
  for (const part of hero.name.split(/[\s&]+/)) {
    if (!part || GENERIC_NAME_WORDS.has(part.toLowerCase())) continue;
    add(name, part, part.length <= 3);
  }
  // Codenames (case-sensitive: many are ordinary words like "Ghost" or "Frank").
  for (const c of codenames) add(name, c, true);
  const ability = [];
  for (const a of abilityNames) add(ability, a, false);
  return { name, ability };
}

function leaksFor(text, matchers) {
  const uniq = (arr) => [...new Map(arr.map((t) => [t.toLowerCase(), t])).values()];
  const nameTerms = uniq(matchers.name.filter((m) => m.re.test(text)).map((m) => m.term));
  const abilityTerms = uniq(matchers.ability.filter((m) => m.re.test(text)).map((m) => m.term));
  return { nameTerms, abilityTerms };
}

/** Names given in parentheses in infobox fields, e.g. "He/Him (Krill)" -> Krill. */
function parentheticalNames(...values) {
  const out = [];
  for (const v of values) {
    for (const m of String(v ?? '').matchAll(/\(([^()]+)\)/g)) {
      const t = m[1].trim();
      if (/^[A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?$/u.test(t) && !/SPECULATION/i.test(t)) out.push(t);
    }
  }
  return out;
}

/**
 * Split "<foreign line> (<English translation>)" into its parts.
 * Returns {text, originalText, spokenLanguage}.
 */
function splitInlineTranslation(text) {
  const m = text.match(/^(.*\S)\s*\(([^()]+)\)\s*$/);
  if (m && SPANISH_HINT.test(m[1]) && !SPANISH_HINT.test(m[2].replace(/[¡¿]/g, ''))) {
    return { text: m[2].trim(), originalText: m[1].trim(), spokenLanguage: 'es' };
  }
  return { text, originalText: null, spokenLanguage: 'en' };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function loadPrevious() {
  try {
    return JSON.parse(await readFile(OUT_JSON, 'utf8'));
  } catch {
    return null;
  }
}

async function fileSize(p) {
  try {
    return (await stat(p)).size;
  } catch {
    return -1;
  }
}

/** rename(), or copy when the source is locked (Windows: EBUSY/EPERM); false if neither works. */
async function moveFile(from, to) {
  try {
    await rename(from, to);
    return true;
  } catch {
    try {
      await copyFile(from, to);
      await unlink(from).catch(() => {}); // a locked leftover is removed by the cleanup of a later run
      return true;
    } catch {
      return false;
    }
  }
}

function looksLikeMp3(buf) {
  if (buf.length < 4) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // "ID3"
  return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0; // MPEG frame sync
}

async function main() {
  const t0 = Date.now();
  console.log(`[wiki] fetching hero list from deadlock-api…`);
  const [heroesEn, heroesRu, itemsEn] = await Promise.all([
    getJson(`${API_BASE}/heroes?language=english`),
    getJson(`${API_BASE}/heroes?language=russian`),
    getJson(`${API_BASE}/items?language=english`),
  ]);
  const ruById = new Map(heroesRu.map((h) => [h.id, h]));
  const playable = heroesEn
    .filter((h) => h.player_selectable === true && h.disabled !== true)
    .sort((a, b) => a.id - b.id);
  console.log(`[wiki] ${playable.length} playable heroes`);

  const abilityNamesByHero = new Map();
  const addAbilityName = (heroId, name) => {
    if (!heroId || !name) return;
    if (!abilityNamesByHero.has(heroId)) abilityNamesByHero.set(heroId, new Set());
    abilityNamesByHero.get(heroId).add(name.trim());
  };
  for (const it of itemsEn) {
    if (it.type === 'ability') addAbilityName(it.hero, it.name);
  }
  // Alternate-form abilities (e.g. Silver's werewolf form) have no `hero` field: take them from the
  // signature abilities' dependent_abilities, as scripts/fetch-api.mjs does.
  const itemByClass = new Map(itemsEn.map((it) => [it.class_name, it]));
  for (const h of playable) {
    for (const slot of [1, 2, 3, 4]) {
      const sig = itemByClass.get(h.items?.[`signature${slot}`]);
      for (const cls of Object.keys(sig?.dependent_abilities ?? {})) {
        const dep = itemByClass.get(cls);
        if (dep?.name && dep.name !== dep.class_name) addAbilityName(h.id, dep.name);
      }
    }
  }

  const previous = await loadPrevious();
  // className -> Map(normalized wiki file name -> local path it was stored at by the previous run).
  // Used to keep the previous local selection (less churn) and to move files saved under older names.
  const prevLocal = new Map();
  for (const h of previous?.heroes ?? []) {
    const m = new Map();
    for (const q of h.quotes ?? []) if (q.audioLocal && q.audioFile) m.set(normFileName(q.audioFile), q.audioLocal);
    prevLocal.set(h.className, m);
  }

  // Map infobox key -> wiki page title via Category:Heroes (fallback for renamed pages).
  let categoryTitles = null;
  async function heroTitleByKey(key) {
    if (!categoryTitles) {
      const j = await getJson(wikiUrl({ action: 'query', list: 'categorymembers', cmtitle: 'Category:Heroes', cmlimit: '500', cmnamespace: '0' }));
      categoryTitles = j.query.categorymembers.map((m) => m.title);
    }
    for (const t of categoryTitles) {
      const page = await wikiParseWikitext(t);
      const ib = page && parseInfobox(page.wikitext);
      if (ib?.key?.trim() === key) return page;
    }
    return null;
  }

  // ---- Per-hero page + voice lines --------------------------------------
  const problems = [];
  const heroData = await mapLimit(playable, async (h) => {
    const className = h.class_name;
    let page = await wikiParseWikitext(h.name);
    let ib = page && parseInfobox(page.wikitext);
    if (!ib || ib.key?.trim() !== className) {
      if (VERBOSE) console.log(`[wiki] ${h.name}: title lookup by key ${className}`);
      page = await heroTitleByKey(className);
      ib = page && parseInfobox(page.wikitext);
    }
    if (!page || !ib) {
      problems.push(`${h.name}: wiki page not found`);
      return { h, page: null, ib: null, voice: null };
    }
    const voice = await wikiParseWikitext(`${page.title}/Voice lines`);
    if (!voice) problems.push(`${h.name}: voice lines page not found`);
    return { h, page, ib, voice };
  });

  // ---- Lore page categories (species) -------------------------------------
  const loreCats = new Map();
  const loreTitles = heroData.filter((d) => d.page).map((d) => `${d.page.title}/Lore`);
  for (let i = 0; i < loreTitles.length; i += 50) {
    const batch = loreTitles.slice(i, i + 50);
    let cont = {};
    do {
      const j = await getJson(wikiUrl({ action: 'query', prop: 'categories', titles: batch.join('|'), cllimit: '500', redirects: '1', ...cont }));
      const norm = new Map((j.query.normalized ?? []).map((n) => [n.to, n.from]));
      for (const p of j.query.pages ?? []) {
        const title = norm.get(p.title) ?? p.title;
        if (p.missing) {
          loreCats.set(title, null);
          continue;
        }
        const prev = loreCats.get(title) ?? [];
        loreCats.set(title, prev.concat((p.categories ?? []).map((c) => c.title.replace(/^Category:/, ''))));
      }
      cont = j.continue ?? null;
    } while (cont);
  }

  // ---- Build hero records + quote candidates -------------------------------
  const heroes = [];
  const pending = []; // {record, rawCandidates, matchers}
  for (const { h, page, ib, voice } of heroData) {
    const record = {
      id: h.id,
      className: h.class_name,
      name: h.name,
      nameRu: ruById.get(h.id)?.name ?? null,
      slug: slugify(h.name),
      wikiTitle: page?.title ?? null,
      wikiUrl: page ? `${WIKI_BASE}/${encodeURIComponent(page.title.replace(/ /g, '_')).replace(/%2F/g, '/')}` : null,
      releaseDate: null,
      releaseDateRaw: null,
      voiceActor: null,
      pronouns: null,
      codenames: [],
      species: null,
      speciesCategories: [],
      loreCategories: [],
      featuredQuote: null,
      quotes: [],
      stats: { voiceLinesParsed: 0, candidatesClean: 0, candidatesLeaky: 0 },
    };
    heroes.push(record);
    if (!ib) continue;

    const rel = oneLine(cleanWiki(ib.release_date ?? ''));
    record.releaseDateRaw = rel || null;
    record.releaseDate = parseDate(rel);
    const va = oneLine(cleanWiki(ib.voice_actor ?? '').replace(/\n+/g, '; '));
    record.voiceActor = va || null;
    const pr = cleanWiki(ib.pronouns ?? '')
      .split(/\n|;/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join('; ');
    record.pronouns = pr || null;
    record.codenames = cleanWiki(ib.codenames ?? '')
      .split(/[;\n]|,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const loreTitle = `${page.title}/Lore`;
    const cats = loreCats.get(loreTitle);
    if (cats) {
      const ignore = new Set(['Lore', 'Unreleased content', page.title, 'Pages with broken file links', 'Pages with script errors']);
      record.loreCategories = [...new Set(cats.filter((c) => !ignore.has(c) && !/^Pages /.test(c)))];
      record.speciesCategories = record.loreCategories.filter((c) => c in SPECIES_CATEGORIES);
      const species = [...new Set(record.speciesCategories.map((c) => SPECIES_CATEGORIES[c]))];
      record.species = species.length ? species : null;
    }

    // Leak matchers: hero name parts + codenames + class_name suffix + names in
    // parentheses of pronouns/voice actor (e.g. "(Krill)", "(Savannah)") + abilities.
    const codenameTerms = [...record.codenames];
    const suffix = h.class_name.replace(/^hero_/, '');
    codenameTerms.push(suffix.charAt(0).toUpperCase() + suffix.slice(1));
    codenameTerms.push(...parentheticalNames(record.pronouns, record.voiceActor));
    codenameTerms.push(...(EXTRA_LEAK_TERMS[h.class_name] ?? []));
    const matchers = buildLeakMatchers(h, codenameTerms, abilityNamesByHero.get(h.id) ?? []);

    // Featured quote from the hero main page.
    const featured = parseFeaturedQuote(page.wikitext);
    const rawCandidates = [];
    if (featured) {
      rawCandidates.push({
        context: 'featured',
        contextDetail: null,
        section: 'Main page quotation',
        file: featured.audioFile,
        text: featured.text,
        originalText: null,
      });
    }

    const parsed = voice ? parseVoiceLines(voice.wikitext) : [];
    record.stats.voiceLinesParsed = parsed.length;
    for (const l of parsed) {
      const context = classifyLine(l);
      if (!context) continue;
      const original = oneLine(cleanWiki(l.rawText));
      let text = l.translation ? l.translation : original;
      let originalText = l.translation ? original : null;
      let spokenLanguage = 'en';
      if (originalText) {
        spokenLanguage = JAPANESE_SCRIPT.test(originalText) ? 'ja' : SPANISH_HINT.test(originalText) ? 'es' : 'other';
      } else {
        ({ text, originalText, spokenLanguage } = splitInlineTranslation(text));
      }
      rawCandidates.push({
        context,
        contextDetail: l.context || null,
        section: [l.h2, l.h3, l.h4].filter(Boolean).join(' > '),
        file: l.file,
        text,
        originalText,
        spokenLanguage,
      });
    }

    if (featured) {
      record.featuredQuote = { text: featured.text, audioFile: featured.audioFile };
      // The main-page quotation normally repeats a voice line; inherit its context/translation.
      const dup = rawCandidates.find((c, i) => i > 0 && c.file && featured.audioFile && c.file === featured.audioFile);
      if (dup) {
        record.featuredQuote.context = dup.context;
        rawCandidates[0].spokenLanguage = dup.spokenLanguage;
        if (dup.originalText) {
          rawCandidates[0].text = dup.text;
          rawCandidates[0].originalText = dup.originalText;
        }
      } else {
        rawCandidates[0].spokenLanguage = 'en';
      }
    }

    pending.push({ record, rawCandidates, matchers });
  }

  // ---- Quote selection -----------------------------------------------------
  // A line said (near-)verbatim by 2+ heroes cannot identify a hero: drop it.
  const heroesByText = new Map();
  for (const { record, rawCandidates } of pending) {
    for (const c of rawCandidates) {
      const key = normText(c.text || '');
      if (!key) continue;
      if (!heroesByText.has(key)) heroesByText.set(key, new Set());
      heroesByText.get(key).add(record.className);
    }
  }

  for (const { record, rawCandidates, matchers } of pending) {
    const h = { name: record.name };
    // Dedupe by normalized text, filter for quality, score leaks.
    const seenText = new Set();
    const kept = [];
    let shared = 0;
    for (const [order, c] of rawCandidates.entries()) {
      if (!c.text) continue;
      const key = normText(c.text);
      if (!key || seenText.has(key)) continue;
      const words = key.split(/\s+/).filter(Boolean);
      if (words.length < 3 || c.text.length < 12) continue;
      if (c.text.length > 200) continue;
      if (/^\(?alt\b/i.test(c.text)) continue; // "(Alt: ...)" variant notes
      seenText.add(key);
      if ((heroesByText.get(key)?.size ?? 0) > 1) {
        shared++;
        continue;
      }
      const { nameTerms, abilityTerms } = leaksFor(`${c.text} ${c.originalText ?? ''}`, matchers);
      const q = {
        text: c.text,
        ...(c.originalText ? { originalText: c.originalText } : {}),
        spokenLanguage: c.spokenLanguage ?? 'en',
        context: c.context,
        contextDetail: c.contextDetail,
        section: c.section,
        audioFile: c.file,
        audioUrl: null,
        audioBytes: null,
        audioLocal: null,
        nameLeak: nameTerms.length > 0,
        abilityLeak: abilityTerms.length > 0,
        ...(nameTerms.length || abilityTerms.length ? { leakTerms: [...nameTerms, ...abilityTerms] } : {}),
      };
      kept.push({ q, order });
    }
    record.stats.sharedWithOtherHeroes = shared;

    // Keep every line: context priority first, then the order on the wiki page (stable across runs).
    kept.sort((a, b) => (CONTEXT_PRIORITY[a.q.context] ?? 99) - (CONTEXT_PRIORITY[b.q.context] ?? 99) || a.order - b.order);
    record.quotes = kept.map((k) => k.q);
    record.stats.candidatesClean = record.quotes.filter((q) => !q.nameLeak && !q.abilityLeak).length;
    record.stats.candidatesLeaky = record.quotes.length - record.stats.candidatesClean;
    if (!record.quotes.length) problems.push(`${h.name}: no quote candidates`);
  }

  // ---- Resolve audio URLs + sizes (imageinfo, 50 titles per request) ------
  const fileInfo = new Map();
  const allFiles = [...new Set(heroes.flatMap((r) => r.quotes.map((q) => q.audioFile).filter(Boolean)))];
  console.log(`[wiki] resolving ${allFiles.length} audio file URLs…`);
  const batches = [];
  for (let i = 0; i < allFiles.length; i += 50) batches.push(allFiles.slice(i, i + 50));
  await mapLimit(batches, async (batch) => {
    const j = await getJson(wikiUrl({ action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime', titles: batch.map((f) => `File:${f}`).join('|') }));
    for (const p of j.query?.pages ?? []) {
      const f = p.title.replace(/^File:/, '');
      const ii = p.imageinfo?.[0];
      if (ii?.url) fileInfo.set(normFileName(f), { url: ii.url, size: ii.size, mime: ii.mime });
    }
  });
  const badUrls = [];
  for (const r of heroes) {
    for (const q of r.quotes) {
      const info = q.audioFile && fileInfo.get(normFileName(q.audioFile));
      if (!info) continue;
      if (!AUDIO_URL_RE.test(info.url) || !(info.size > 0)) {
        badUrls.push(`${r.name}: ${q.audioFile} -> ${info.url} (${info.size} bytes)`);
        continue;
      }
      q.audioUrl = info.url;
      q.audioBytes = info.size;
    }
  }

  // ---- Audio policy ---------------------------------------------------------
  const voicedFiles = new Map(); // url -> bytes (a file can back two quotes)
  for (const r of heroes) for (const q of r.quotes) if (q.audioUrl) voicedFiles.set(q.audioUrl, q.audioBytes);
  const voicedBytes = [...voicedFiles.values()].reduce((s, b) => s + b, 0);
  const localAll = voicedBytes <= AUDIO_BUDGET_BYTES;
  console.log(
    `[wiki] voiced lines: ${voicedFiles.size} files, ${(voicedBytes / 1048576).toFixed(1)} MB -> ` +
      (localAll ? 'storing all of them locally' : `over the ${AUDIO_BUDGET_BYTES / 1048576} MB budget: ${LOCAL_AUDIO_PER_HERO} local lines per hero, the rest stream from the wiki CDN`),
  );

  // ---- Download the local selection ----------------------------------------
  let downloaded = 0;
  let reused = 0;
  let moved = 0;
  let removed = 0;
  const downloadErrors = [];
  const audioName = (file) => `${createHash('sha1').update(normFileName(file)).digest('hex').slice(0, 10)}.mp3`;
  if (NO_AUDIO) {
    // Keep public/audio as is: reuse whatever the previous run stored that still exists.
    for (const r of heroes) {
      const prev = prevLocal.get(r.className) ?? new Map();
      for (const q of r.quotes) {
        const rel = q.audioUrl && prev.get(normFileName(q.audioFile));
        if (rel && (await fileSize(path.join(ROOT, 'public', ...rel.split('/')))) === q.audioBytes) q.audioLocal = rel;
      }
      r.stats.audioLocal = r.quotes.filter((q) => q.audioLocal).length;
    }
  }
  if (!NO_AUDIO) await mapLimit(heroes, async (r) => {
    const prev = prevLocal.get(r.className) ?? new Map();
    const fits = (q) => q.audioUrl && q.audioBytes > 0 && q.audioBytes <= MAX_AUDIO_BYTES;
    let chosen;
    if (localAll) {
      chosen = r.quotes.filter(fits);
    } else {
      // English, spoiler-free, short lines first; among equals keep what the previous run stored
      // (fewer downloads, stable clips), then spread over contexts (round-robin) for variety.
      const tier = (q) =>
        (q.spokenLanguage !== 'en') * 4 + (q.nameLeak || q.abilityLeak) * 2 + (q.audioBytes > PREFERRED_AUDIO_BYTES) * 1;
      const ctxSeen = new Map();
      const ranked = r.quotes.filter(fits).map((q, idx) => {
        const k = ctxSeen.get(q.context) ?? 0;
        ctxSeen.set(q.context, k + 1);
        return { q, idx, round: k, tier: tier(q), had: prev.has(normFileName(q.audioFile)) ? 0 : 1 };
      });
      ranked.sort((a, b) => a.tier - b.tier || a.had - b.had || a.round - b.round || a.idx - b.idx);
      chosen = [];
      const files = new Set();
      for (const { q } of ranked) {
        if (files.size >= LOCAL_AUDIO_PER_HERO) break;
        if (!files.has(q.audioUrl)) files.add(q.audioUrl);
        chosen.push(q);
      }
      // A second quote backed by an already chosen file also gets the local copy.
      for (const q of r.quotes) if (!chosen.includes(q) && q.audioUrl && files.has(q.audioUrl)) chosen.push(q);
    }
    const dir = path.join(AUDIO_DIR, r.slug);
    await mkdir(dir, { recursive: true });
    const keep = new Set();
    const done = new Map(); // file name -> rel (or null when it failed)
    for (const q of chosen) {
      const name = audioName(q.audioFile);
      const rel = `audio/heroes/${r.slug}/${name}`;
      if (done.has(name)) {
        if (done.get(name)) q.audioLocal = rel;
        continue;
      }
      const abs = path.join(dir, name);
      if (!FORCE && (await fileSize(abs)) === q.audioBytes) {
        q.audioLocal = rel;
        keep.add(name);
        done.set(name, rel);
        reused++;
        continue;
      }
      // Stored by an earlier run under another name (e.g. the old positional n.mp3): move it.
      const old = prev.get(normFileName(q.audioFile));
      const oldAbs = old && path.join(ROOT, 'public', ...old.split('/'));
      if (!FORCE && oldAbs && oldAbs !== abs && (await fileSize(oldAbs)) === q.audioBytes && (await moveFile(oldAbs, abs))) {
        q.audioLocal = rel;
        keep.add(name);
        done.set(name, rel);
        moved++;
        continue;
      }
      try {
        const { buf, headers } = await httpGet(q.audioUrl);
        const ct = headers.get('content-type') || '';
        if (!/audio|octet-stream/i.test(ct) || !looksLikeMp3(buf)) throw new Error(`unexpected content (${ct})`);
        if (buf.length > MAX_AUDIO_BYTES) throw new Error(`too large (${buf.length})`);
        await writeFile(`${abs}.part`, buf);
        await rename(`${abs}.part`, abs);
        q.audioLocal = rel;
        keep.add(name);
        done.set(name, rel);
        downloaded++;
      } catch (err) {
        done.set(name, null);
        await unlink(`${abs}.part`).catch(() => {});
        downloadErrors.push(`${r.name}: ${q.audioFile}: ${err.message}`);
      }
    }
    // Remove files this run does not reference (old positional names, lines no longer selected).
    for (const f of await readdir(dir)) {
      if (/\.(mp3|part)$/i.test(f) && !keep.has(f)) {
        try {
          await unlink(path.join(dir, f));
          removed++;
        } catch (err) {
          downloadErrors.push(`${r.name}: could not remove stale ${f} (${err.code ?? err.message}); the next run retries`);
        }
      }
    }
    r.stats.audioLocal = r.quotes.filter((q) => q.audioLocal).length;
  });
  for (const r of heroes) {
    r.stats.audioRemote = r.quotes.filter((q) => q.audioUrl && !q.audioLocal).length;
    r.stats.noAudio = r.quotes.filter((q) => !q.audioUrl).length;
  }

  // ---- Write output -------------------------------------------------------
  const missing = {
    voiceActor: heroes.filter((r) => !r.voiceActor).map((r) => r.name),
    releaseDate: heroes.filter((r) => !r.releaseDate).map((r) => r.name),
    pronouns: heroes.filter((r) => !r.pronouns).map((r) => r.name),
    codenames: heroes.filter((r) => !r.codenames.length).map((r) => r.name),
    species: heroes.filter((r) => !r.species).map((r) => r.name),
    featuredQuote: heroes.filter((r) => !r.featuredQuote).map((r) => r.name),
    fewQuotes: heroes.filter((r) => r.quotes.filter((q) => !q.nameLeak && !q.abilityLeak).length < 10).map((r) => r.name),
    // fewer than 3 English spoiler-free voiced lines (local or CDN): not enough for Voice mode
    fewAudio: heroes
      .map((r) => [r.name, r.quotes.filter((q) => q.audioUrl && !q.nameLeak && q.spokenLanguage === 'en').length])
      .filter(([, n]) => n < 3)
      .map(([name, n]) => `${name} (${n})`),
  };

  const output = {
    generatedAt: new Date().toISOString(),
    source: {
      wiki: WIKI_BASE,
      wikiApi: WIKI_API,
      heroList: `${API_BASE}/heroes?language=english (player_selectable && !disabled)`,
      license: 'Wiki text and audio: The Deadlock Wiki (deadlock.wiki), CC BY-NC-SA 4.0; game audio (c) Valve Corporation. Fan project, not affiliated with Valve.',
      notes: [
        'Infobox hero fields available on the wiki: key, voice_actor, release_date, codenames, pronouns (plus display-only params). There are no species/affiliation/occupation/age fields.',
        'species is derived ONLY from wiki categories on "<Hero>/Lore" pages (Humans, Ixians, Undead, Lore:Undead, Vampires, Gods); null when the wiki has no such category.',
        'quotes are English voice-line transcriptions from "<Hero>/Voice lines" (contexts: featured main-page quotation, select, unselect, ability upgrade, pre/post-game, kill, killstreak, respawn, situational). Mechanical pings (ability ready/cooldown/use, items, reminders, efforts, pain), conversations and lines about other heroes are excluded, as is any line that 2+ heroes say verbatim.',
        'For non-English lines (Yamato: Japanese, some Ivy lines: Spanish) text is the wiki English translation, originalText is the spoken line and spokenLanguage is ja/es; the audio is in that language.',
        'section/contextDetail are internal metadata (the section can contain an ability name) and should not be shown to players before they guess.',
        'nameLeak: line contains the hero name, a name part, a codename, the class_name suffix or a character name from the pronouns/voice-actor fields (e.g. Krill, Savannah). abilityLeak: line contains one of the hero ability names (deadlock-api). leakTerms lists matches.',
        'Every usable line is kept (no per-hero limit). audioUrl/audioBytes: the wiki CDN file (imageinfo), null when the wiki has no file. audioLocal: local copy relative to the site base (public/), e.g. "audio/heroes/abrams/1a2b3c4d5e.mp3" (sha1 of the wiki file name), null when the line is only on the CDN.',
        `Audio policy: all voiced lines are stored locally when they total <= ${AUDIO_BUDGET_BYTES / 1048576} MB, otherwise ${LOCAL_AUDIO_PER_HERO} per hero (English, spoiler-free, short first) and the rest stream from the CDN. This run: ${localAll ? 'all local' : 'local subset + CDN'} (${(voicedBytes / 1048576).toFixed(1)} MB of voiced lines).`,
        'The CDN (cdn.deadlock.wiki) only allows CORS from deadlock.wiki: play its URLs with a plain <audio>/new Audio() (no crossOrigin, no fetch()/Web Audio).',
      ],
    },
    idToClassName: Object.fromEntries(heroes.map((r) => [String(r.id), r.className])),
    missing,
    heroes,
  };
  await mkdir(path.dirname(OUT_JSON), { recursive: true });
  await writeFile(OUT_JSON, JSON.stringify(output, null, 2) + '\n', 'utf8');

  // ---- Report -------------------------------------------------------------
  const totalQuotes = heroes.reduce((s, r) => s + r.quotes.length, 0);
  const cleanQuotes = heroes.reduce((s, r) => s + r.quotes.filter((q) => !q.nameLeak && !q.abilityLeak).length, 0);
  const localFiles = new Set(heroes.flatMap((r) => r.quotes.map((q) => q.audioLocal).filter(Boolean)));
  let audioBytes = 0;
  for (const rel of localFiles) audioBytes += Math.max(0, await fileSize(path.join(ROOT, 'public', ...rel.split('/'))));
  const withUrl = heroes.reduce((s, r) => s + r.quotes.filter((q) => q.audioUrl).length, 0);
  const localQuotes = heroes.reduce((s, r) => s + r.quotes.filter((q) => q.audioLocal).length, 0);
  console.log(`[wiki] heroes: ${heroes.length}`);
  console.log(`[wiki] quotes: ${totalQuotes} (${cleanQuotes} spoiler-light)`);
  console.log(`[wiki] audio: ${withUrl}/${totalQuotes} quotes voiced; ${localQuotes} play a local file, ${withUrl - localQuotes} stream from the CDN`);
  console.log(`[wiki] local audio: ${localFiles.size} files, ${(audioBytes / 1048576).toFixed(2)} MB (${downloaded} downloaded, ${moved} renamed, ${reused} reused, ${removed} removed)${NO_AUDIO ? ' [--no-audio]' : ''}`);
  for (const b of badUrls) console.warn(`[wiki] unexpected audio URL (ignored): ${b}`);
  for (const [k, v] of Object.entries(missing)) if (v.length) console.log(`[wiki] missing ${k} (${v.length}): ${v.join(', ')}`);
  for (const p of problems) console.warn(`[wiki] problem: ${p}`);
  for (const e of downloadErrors) console.warn(`[wiki] download error: ${e}`);
  console.log(`[wiki] wrote ${path.relative(ROOT, OUT_JSON)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

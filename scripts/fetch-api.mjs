#!/usr/bin/env node
// deadlockDle: fetch hero / ability / shop-item data + images from the Deadlock API.
//
// Usage (from the project root):
//   node scripts/fetch-api.mjs              # fetch data, download missing or changed images
//   node scripts/fetch-api.mjs --force      # re-download every image
//   node scripts/fetch-api.mjs --no-images  # only rebuild data/raw/api-*.json
//
// Output:
//   data/raw/api-heroes.json   (44 playable heroes + their 4 abilities, plus alternate-form abilities as slot 5+)
//   data/raw/api-items.json    (shopable upgrades)
//   data/raw/image-sources.json (local image path -> upstream URL it was downloaded from)
//   public/img/heroes/<slug>/{icon,card,critical,gloat,vertical,minimap,background}.webp + name.svg
//   public/img/abilities/<heroSlug>/<slot>.webp   (slot 1-4, alternate forms 5+)
//   public/img/items/<slug>.webp  and  public/img/items/shop/<slug>.webp
//
// Image files are keyed by path (abilities by slot, heroes/items by slug), so an existing file is
// reused only when image-sources.json says it came from the same upstream URL; when Valve swaps
// an ability in a slot or changes art (new URL), the file is downloaded again. File size/content
// is deliberately not compared: scripts/optimize-images.mjs downscales some files afterwards.
// If image-sources.json does not exist yet, files already on disk are trusted as-is and recorded.
//
// Only Node built-ins are used. Downloaded files are treated as untrusted data:
// they are written to disk after a magic-byte check and never executed.

import { mkdir, writeFile, rename, stat, unlink, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const SOURCES_FILE = path.join(RAW_DIR, 'image-sources.json');

const API = 'https://api.deadlock-api.com/v1/assets';
const USER_AGENT = 'deadlockDle-data-fetcher/0.1';
const LANGS = { ru: 'russian', en: 'english' };
/** Name of the form a hero's alternate-form abilities belong to (the API has no such label). */
const FORM_LABELS = {
  hero_werewolf: { ru: 'Облик оборотня', en: 'Werewolf form' }, // Silver, after Lycan Curse
};

const args = new Set(process.argv.slice(2));
const FORCE = args.has('--force');
const NO_IMAGES = args.has('--no-images');
const concArg = process.argv.slice(2).find((a) => a.startsWith('--concurrency='));
const CONCURRENCY = Math.max(1, Math.min(6, Number(concArg?.split('=')[1]) || 6));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- networking

async function fetchWithRetry(url, { attempts = 6 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: '*/*' } });
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) {
        const ra = Number(res.headers.get('retry-after'));
        const wait = Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1000 * 2 ** i;
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
        await res.body?.cancel();
        await sleep(Math.min(wait, 30000));
        continue;
      }
      await res.body?.cancel();
      throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { fatal: true });
    } catch (err) {
      if (err.fatal) throw err;
      lastErr = err;
      await sleep(Math.min(1000 * 2 ** i, 30000));
    }
  }
  throw lastErr;
}

async function fetchJson(url) {
  const res = await fetchWithRetry(url);
  return res.json();
}

/** Run async fn over items with at most `limit` in flight. */
async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

// ---------------------------------------------------------------- helpers

/** "Lady Geist" -> "lady-geist", "Mo & Krill" -> "mo-and-krill" */
export function slugify(name) {
  return String(name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", mdash: '—', ndash: '–', hellip: '…' };

/** Strip the game's tooltip HTML (inline svg icons, spans, img) to plain text. */
export function stripHtml(html, replacePlaceholder) {
  if (html == null) return null;
  let s = String(html);
  s = s.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  s = s.replace(/<img\b[^>]*>/gi, ' ');
  s = s.replace(/\r?\n/g, ' ');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(p|div|li)>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith('#') && k !== '#39') return String.fromCodePoint(parseInt(k.slice(1), 10));
    return ENTITIES[k] ?? m;
  });
  if (replacePlaceholder) s = s.replace(/\{s:([A-Za-z0-9_]+)\}/g, (m, key) => replacePlaceholder(key) ?? '');
  s = s.replace(/\(\s*\)/g, ''); // "Move (<svg key icon>):" -> "Move:"
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t ]+/g, ' ').replace(/ +([,.;:!?%)])/g, '$1').replace(/\( +/g, '(').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s || null;
}

const num = (v) => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const round = (v, d = 2) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const UNIT_M = 0.0254; // Source 2 unit (inch) -> metres

const loc = (ru, en) => ({ ru: ru ?? null, en: en ?? null });

const extOf = (url, fallback) => {
  const m = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(String(url));
  const e = (m?.[1] || fallback).toLowerCase();
  return e === 'jpeg' ? 'jpg' : e;
};

/** Pick the webp url, fall back to png. The extension is taken from the real URL
 *  (some *_webp fields actually point at .svg files). Returns {url, ext}. */
function pickImage(obj, base) {
  if (!obj) return null;
  if (obj[`${base}_webp`]) return { url: obj[`${base}_webp`], ext: extOf(obj[`${base}_webp`], 'webp') };
  if (obj[base]) return { url: obj[base], ext: extOf(obj[base], 'png') };
  return null;
}

// ---------------------------------------------------------------- downloads

const downloads = []; // {url, rel}
const stats = { downloaded: 0, refreshed: [], skipped: 0, failed: [], suspicious: [] };

/** Previous image-sources.json (rel -> url), or null when it does not exist yet (bootstrap). */
let prevSources = null;
/** rel -> url of every file on disk after this run; written back to image-sources.json. */
const sources = new Map();

async function loadSources() {
  let text;
  try {
    text = await readFile(SOURCES_FILE, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  let files;
  try {
    files = JSON.parse(text.replace(/^\uFEFF/, '')).files;
  } catch (err) {
    throw new Error(`data/raw/image-sources.json is not valid JSON (${err.message}); delete it to re-bootstrap or run with --force`);
  }
  if (!files || typeof files !== 'object') throw new Error('data/raw/image-sources.json: "files" object missing; delete it to re-bootstrap or run with --force');
  return new Map(Object.entries(files).filter(([, v]) => typeof v === 'string'));
}

async function writeSources() {
  const files = Object.fromEntries([...sources].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const out = {
    notes: 'Written by scripts/fetch-api.mjs. Local image path (relative to public/) -> upstream URL the file was downloaded from. An existing file is re-downloaded when its upstream URL changes.',
    count: sources.size,
    files,
  };
  await writeFile(SOURCES_FILE, JSON.stringify(out, null, 2) + '\n');
}

/** Register an image download; returns the relative web path (no leading slash). */
function queueImage(src, relNoExt) {
  if (!src) return null;
  const rel = `${relNoExt}.${src.ext}`;
  const queued = downloads.find((d) => d.rel === rel);
  if (!queued) downloads.push({ url: src.url, rel });
  else if (queued.url !== src.url) console.warn(`  two images map to ${rel}; keeping ${queued.url}, ignoring ${src.url}`);
  return rel;
}

function sniffOk(buf, ext) {
  const head = buf.subarray(0, 16);
  if (ext === 'webp') return head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP';
  if (ext === 'png') return head[0] === 0x89 && head.toString('ascii', 1, 4) === 'PNG';
  if (ext === 'jpg' || ext === 'jpeg') return head[0] === 0xff && head[1] === 0xd8;
  if (ext === 'svg') return /<svg[\s>]/i.test(buf.subarray(0, 4096).toString('utf8'));
  return false;
}

async function exists(file) {
  try {
    const s = await stat(file);
    return s.isFile() && s.size > 0;
  } catch {
    return false;
  }
}

async function downloadOne({ url, rel }) {
  const dest = path.join(PUBLIC_DIR, ...rel.split('/'));
  const onDisk = await exists(dest);
  if (!FORCE && onDisk) {
    // No manifest yet (first run after it was introduced): trust the file and record its source.
    const knownUrl = prevSources ? prevSources.get(rel) : url;
    if (knownUrl === url) {
      sources.set(rel, url);
      stats.skipped++;
      return;
    }
    stats.refreshed.push(rel); // upstream URL changed (or unknown): download again
  }
  try {
    const res = await fetchWithRetry(url);
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = path.extname(rel).slice(1).toLowerCase();
    if (!sniffOk(buf, ext)) throw new Error(`unexpected content (not ${ext})`);
    if (ext === 'svg' && /<script|\son[a-z]+\s*=|javascript:/i.test(buf.toString('utf8'))) {
      stats.suspicious.push(rel); // keep it, but only ever use it via <img src>
    }
    await mkdir(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.part`;
    await writeFile(tmp, buf);
    await rename(tmp, dest);
    sources.set(rel, url);
    stats.downloaded++;
  } catch (err) {
    stats.failed.push({ rel, url, error: String(err.message || err) });
    // The old file (if any) is still on disk: keep describing it, so the next run retries.
    if (onDisk && prevSources?.has(rel)) sources.set(rel, prevSources.get(rel));
    try {
      await unlink(`${dest}.part`);
    } catch {
      /* ignore */
    }
  }
}

// ---------------------------------------------------------------- main

async function main() {
  const t0 = Date.now();
  const urls = {
    heroes: Object.fromEntries(Object.entries(LANGS).map(([k, l]) => [k, `${API}/heroes?language=${l}`])),
    items: Object.fromEntries(Object.entries(LANGS).map(([k, l]) => [k, `${API}/items?language=${l}`])),
  };
  console.log('Fetching API data...');
  const [heroesRu, heroesEn, itemsRu, itemsEn] = await Promise.all([
    fetchJson(urls.heroes.ru),
    fetchJson(urls.heroes.en),
    fetchJson(urls.items.ru),
    fetchJson(urls.items.en),
  ]);
  console.log(`  heroes: ${heroesEn.length} entries, items: ${itemsEn.length} entries`);

  const heroRuById = new Map(heroesRu.map((h) => [h.id, h]));
  const itemEnByClass = new Map(itemsEn.map((i) => [i.class_name, i]));
  const itemRuByClass = new Map(itemsRu.map((i) => [i.class_name, i]));
  const itemRuById = new Map(itemsRu.map((i) => [i.id, i]));

  // ---------------- heroes
  const playable = heroesEn
    .filter((h) => h.player_selectable === true && h.disabled !== true)
    .sort((a, b) => a.id - b.id);

  const usedHeroSlugs = new Set();
  const heroes = playable.map((en) => {
    const ru = heroRuById.get(en.id) || {};
    let slug = slugify(en.name);
    if (!slug || usedHeroSlugs.has(slug)) slug = `${slug || 'hero'}-${en.id}`;
    usedHeroSlugs.add(slug);

    const ss = en.starting_stats || {};
    const sv = (k) => num(ss[k]?.value);

    // primary weapon
    const wEn = itemEnByClass.get(en.items?.weapon_primary);
    const wRu = itemRuByClass.get(en.items?.weapon_primary);
    const wi = wEn?.weapon_info || {};
    const pellets = num(wi.bullets) ?? 1;
    const bulletDamage = num(wi.bullet_damage);

    const stats = {
      maxHealth: sv('max_health'),
      healthRegen: sv('base_health_regen'),
      bulletResist: sv('bullet_armor_damage_reduction'),
      spiritResist: sv('tech_armor_damage_reduction'),
      maxMoveSpeed: sv('max_move_speed'),
      sprintSpeed: sv('sprint_speed'),
      stamina: sv('stamina'),
      lightMeleeDamage: sv('light_melee_damage'),
      heavyMeleeDamage: sv('heavy_melee_damage'),
      // weapon (from the hero's primary weapon item)
      dps: round(num(wi.damage_per_second), 1),
      dpsWithReload: round(num(wi.damage_per_second_with_reload), 1),
      bulletDamage: round(bulletDamage, 2),
      pellets,
      damagePerShot: round(num(wi.damage_per_shot), 2),
      damagePerMagazine: round(num(wi.damage_per_magazine), 1),
      clipSize: num(wi.clip_size),
      roundsPerSecond: round(num(wi.shots_per_second), 2),
      reloadTime: round(num(wi.reload_duration), 2),
      bulletVelocityM: wi.bullet_speed != null ? Math.round(num(wi.bullet_speed) * UNIT_M) : null,
      falloffStartM: wi.damage_falloff_start_range != null ? Math.round(num(wi.damage_falloff_start_range) * UNIT_M) : null,
      falloffEndM: wi.damage_falloff_end_range != null ? Math.round(num(wi.damage_falloff_end_range) * UNIT_M) : null,
    };
    for (const k of Object.keys(stats)) if (stats[k] == null) delete stats[k];

    // abilities: signature1..4 (4 = ultimate), then alternate-form abilities (slot 5+)
    const buildAbility = (slot, aEn, aRu) => {
      const placeholderFor = (heroName, props) => (key) => {
        if (key === 'hero_name') return heroName;
        const p = props?.[key];
        if (p?.value == null) return null;
        return `${p.value}${p.postfix && !String(p.postfix).includes('{') ? p.postfix : ''}`;
      };
      const phEn = placeholderFor(en.name, aEn.properties);
      const phRu = placeholderFor(ru.name || en.name, aRu?.properties || aEn.properties);
      const dEn = aEn.description || {};
      const dRu = aRu?.description || {};
      // Some newer abilities have no desc; fall back to the tooltip's info sections.
      const tooltipText = (a, ph) => {
        const parts = (a?.tooltip_details?.info_sections || [])
          .map((s) => s?.loc_string)
          .filter((s) => typeof s === 'string' && s && !s.startsWith('#'))
          .map((s) => stripHtml(s, ph))
          .filter(Boolean);
        return parts.length ? parts.join('\n') : null;
      };
      const pickDesc = (d, a, ph) => stripHtml(d.desc ?? d.passive ?? d.active ?? null, ph) ?? tooltipText(a, ph);
      const cd = num(aEn.properties?.AbilityCooldown?.value);
      return {
        slot,
        id: aEn.id,
        className: aEn.class_name,
        name: loc(aRu?.name, aEn.name),
        abilityType: aEn.ability_type ?? null,
        description: loc(pickDesc(dRu, aRu, phRu), pickDesc(dEn, aEn, phEn)),
        quip: loc(stripHtml(dRu.quip, phRu), stripHtml(dEn.quip, phEn)),
        cooldown: cd && cd > 0 ? cd : null,
        icon: queueImage(pickImage(aEn, 'image'), `img/abilities/${slug}/${slot}`),
      };
    };
    const abilities = [1, 2, 3, 4].map((slot) => {
      const cls = en.items?.[`signature${slot}`];
      const aEn = itemEnByClass.get(cls);
      const aRu = itemRuByClass.get(cls) || itemRuById.get(aEn?.id);
      if (!aEn) return { slot, className: cls ?? null, missing: true };
      return buildAbility(slot, aEn, aRu);
    });
    // Alternate-form abilities: sub-abilities that replace a signature while the hero is transformed
    // (dependent_abilities flagged DisplayAsSubAbility, e.g. Silver's werewolf form). Recasts/triggers
    // (no flag, mostly unnamed) are not separate abilities and are skipped. Slots 5+ in parent-slot order.
    let altSlot = 5;
    const seenAlt = new Set();
    for (const parent of abilities.filter((a) => !a.missing)) {
      const deps = itemEnByClass.get(parent.className)?.dependent_abilities || {};
      for (const [cls, dep] of Object.entries(deps)) {
        const flags = Array.isArray(dep?.flags) ? dep.flags : [];
        const aEn = itemEnByClass.get(cls);
        if (!flags.includes('DisplayAsSubAbility') || !aEn || seenAlt.has(cls)) continue;
        if (!aEn.name || aEn.name === aEn.class_name || !pickImage(aEn, 'image')) continue;
        seenAlt.add(cls);
        const aRu = itemRuByClass.get(cls) || itemRuById.get(aEn.id);
        const form = FORM_LABELS[en.class_name] ?? null;
        if (!form) console.warn(`  ${en.name}: alternate-form ability ${aEn.name} has no form label (add ${en.class_name} to FORM_LABELS)`);
        abilities.push({ ...buildAbility(altSlot++, aEn, aRu), alt: true, altOf: parent.slot, form });
      }
    }

    const img = en.images || {};
    const images = {
      icon: queueImage(pickImage(img, 'icon_image_small'), `img/heroes/${slug}/icon`),
      card: queueImage(pickImage(img, 'icon_hero_card'), `img/heroes/${slug}/card`),
      critical: queueImage(pickImage(img, 'hero_card_critical'), `img/heroes/${slug}/critical`),
      gloat: queueImage(pickImage(img, 'hero_card_gloat'), `img/heroes/${slug}/gloat`),
      vertical: queueImage(pickImage(img, 'top_bar_vertical_image'), `img/heroes/${slug}/vertical`),
      minimap: queueImage(pickImage(img, 'minimap_image'), `img/heroes/${slug}/minimap`),
      background: queueImage(pickImage(img, 'background_image'), `img/heroes/${slug}/background`),
      name: img.name_image ? queueImage({ url: img.name_image, ext: 'svg' }, `img/heroes/${slug}/name`) : null,
    };

    const lore = (h) => stripHtml(h.description?.lore);
    return {
      id: en.id,
      slug,
      className: en.class_name,
      name: loc(ru.name, en.name),
      gender: en.gender ?? null,
      heroType: en.hero_type ?? null,
      complexity: num(en.complexity),
      weapon: loc(ru.gun_tag, en.gun_tag),
      gun: wEn ? { className: wEn.class_name, name: loc(wRu?.name, wEn.name) } : null,
      tags: { ru: Array.isArray(ru.tags) ? ru.tags : [], en: Array.isArray(en.tags) ? en.tags : [] },
      role: loc(stripHtml(ru.description?.role), stripHtml(en.description?.role)),
      playstyle: loc(stripHtml(ru.description?.playstyle), stripHtml(en.description?.playstyle)),
      lore: loc(lore(ru), lore(en)),
      color: en.colors?.style_hex ? String(en.colors.style_hex).toUpperCase() : null,
      stats,
      abilities,
      images,
    };
  });

  // ---------------- shop items
  const shop = itemsEn
    .filter((i) => i.type === 'upgrade' && i.shopable === true)
    .sort((a, b) => (a.item_slot_type || '').localeCompare(b.item_slot_type || '') || (a.item_tier ?? 0) - (b.item_tier ?? 0) || a.name.localeCompare(b.name));
  const nameById = new Map(itemsEn.map((i) => [i.class_name, i]));
  const usedItemSlugs = new Set();
  const itemSlugByClass = new Map();
  for (const i of shop) {
    let slug = slugify(i.name);
    if (!slug || usedItemSlugs.has(slug)) slug = `${slug || 'item'}-${slugify(i.class_name)}`;
    usedItemSlugs.add(slug);
    itemSlugByClass.set(i.class_name, slug);
  }

  const descOf = (d) => {
    if (!d) return null;
    const parts = [d.desc, d.desc2, d.passive, d.active].map((x) => stripHtml(x)).filter(Boolean);
    return parts.length ? parts.join('\n') : null;
  };
  const statLines = (iEn, iRu) => {
    const out = [];
    const seen = new Set();
    for (const sec of iEn.tooltip_sections || []) {
      for (const attr of sec.section_attributes || []) {
        const keys = [...(attr.elevated_properties || []).map((k) => [k, true]), ...(attr.important_properties || []).map((k) => [k, false]), ...(attr.properties || []).map((k) => [k, false])];
        for (const [key, elevated] of keys) {
          if (seen.has(key)) continue;
          const pEn = iEn.properties?.[key];
          const pRu = iRu?.properties?.[key];
          if (!pEn || pEn.value == null || pEn.value === '' || pEn.value === '0' || pEn.value === 0) continue;
          seen.add(key);
          const lblEn = pEn.label || pEn.postvalue_label;
          const lblRu = pRu?.label || pRu?.postvalue_label;
          if (!lblEn) continue;
          const raw = String(pEn.value).trim();
          const v = num(raw) ?? (/^-?\d/.test(raw) ? parseFloat(raw) : null);
          const prefix = String(pEn.prefix || '');
          const postfix = pEn.postfix && !String(pEn.postfix).includes('{') ? String(pEn.postfix) : '';
          const rawSuffix = raw.replace(/^[-+]?[\d.]+/, '').trim();
          // the value sometimes already carries its unit ("1.75m"); the postfix then wins
          const body = postfix && rawSuffix ? `${raw.slice(0, raw.length - rawSuffix.length).trim()}${postfix}` : `${raw}${postfix}`;
          let sign = '';
          if (!/^[-+]/.test(raw)) {
            if (prefix.includes('{s:sign}')) sign = v != null && v > 0 ? '+' : '';
            else if (prefix === '+' || prefix === '-') sign = prefix;
          }
          out.push({
            key,
            section: sec.section_type ?? null,
            value: v ?? raw,
            unit: postfix.trim() || rawSuffix || null,
            text: `${sign}${body}`,
            label: loc(lblRu ? stripHtml(lblRu) : null, stripHtml(lblEn)),
            elevated,
          });
        }
      }
    }
    return out;
  };

  const items = shop.map((iEn) => {
    const iRu = itemRuByClass.get(iEn.class_name) || itemRuById.get(iEn.id);
    const slug = itemSlugByClass.get(iEn.class_name);
    const iconSrc = pickImage(iEn, 'image');
    const shopSrc = pickImage(iEn, 'shop_image');
    const icon = queueImage(iconSrc, `img/items/${slug}`);
    let shopImage = null;
    if (shopSrc && (!iconSrc || shopSrc.url !== iconSrc.url)) shopImage = queueImage(shopSrc, `img/items/shop/${slug}`);
    else if (shopSrc) shopImage = icon;
    return {
      id: iEn.id,
      className: iEn.class_name,
      slug,
      name: loc(iRu?.name, iEn.name),
      category: iEn.item_slot_type ?? null,
      tier: num(iEn.item_tier),
      cost: num(iEn.cost),
      isActive: iEn.is_active_item === true,
      activation: iEn.activation ?? null,
      description: loc(descOf(iRu?.description), descOf(iEn.description)),
      stats: statLines(iEn, iRu),
      components: (iEn.component_items || []).map((c) => itemSlugByClass.get(c) || nameById.get(c)?.class_name || c),
      shopFilters: iEn.shop_filters || [],
      icon,
      shopImage,
    };
  });

  // builds-into (reverse of components)
  const bySlug = new Map(items.map((i) => [i.slug, i]));
  for (const i of items) i.upgradesTo = [];
  for (const i of items) for (const c of i.components) bySlug.get(c)?.upgradesTo.push(i.slug);

  // ---------------- downloads
  if (!NO_IMAGES) {
    prevSources = await loadSources();
    if (!prevSources) console.log('  data/raw/image-sources.json not found: trusting images already on disk and recording their sources');
    console.log(`Downloading ${downloads.length} images (concurrency ${CONCURRENCY}${FORCE ? ', --force' : ''})...`);
    await pool(downloads, CONCURRENCY, downloadOne);
    await writeSources();
    console.log(
      `  downloaded ${stats.downloaded} (${stats.refreshed.length} replaced because the upstream image changed), ` +
        `skipped (unchanged) ${stats.skipped}, failed ${stats.failed.length}`,
    );
    for (const rel of stats.refreshed) console.log(`  upstream changed: ${rel}`);
    for (const f of stats.failed) console.warn(`  FAILED ${f.rel}: ${f.error}`);
    if (stats.suspicious.length) console.warn(`  SVGs with script-like content (use only via <img>): ${stats.suspicious.join(', ')}`);
    // Null-out paths that could not be downloaded so the app never references a missing file.
    const failed = new Set(stats.failed.map((f) => f.rel));
    if (failed.size) {
      for (const h of heroes) {
        for (const k of Object.keys(h.images)) if (failed.has(h.images[k])) h.images[k] = null;
        for (const a of h.abilities) if (failed.has(a.icon)) a.icon = null;
      }
      for (const i of items) {
        if (failed.has(i.icon)) i.icon = null;
        if (failed.has(i.shopImage)) i.shopImage = null;
      }
    }
  }

  // ---------------- write
  const generatedAt = new Date().toISOString();
  await mkdir(RAW_DIR, { recursive: true });
  const heroesOut = {
    generatedAt,
    source: { name: 'Deadlock API (deadlock-api.com)', urls: [urls.heroes.ru, urls.heroes.en, urls.items.ru, urls.items.en] },
    notes: 'Playable heroes = player_selectable && !disabled. Image paths are relative to the site base (public/). stats.* weapon values come from the primary weapon item weapon_info; *M fields are metres. abilities: slots 1-4 = signature1..4 (4 = ultimate); slot 5+ = alternate-form abilities (alt: true, altOf = the slot they replace, form = FORM_LABELS).',
    count: heroes.length,
    heroes,
  };
  const itemsOut = {
    generatedAt,
    source: { name: 'Deadlock API (deadlock-api.com)', urls: [urls.items.ru, urls.items.en] },
    notes: 'Shop items = type "upgrade" && shopable. icon = item_slot glyph ("image"), shopImage = shop tile art ("shop_image"). components/upgradesTo reference item slugs.',
    count: items.length,
    items,
  };
  await writeFile(path.join(RAW_DIR, 'api-heroes.json'), JSON.stringify(heroesOut, null, 2) + '\n');
  await writeFile(path.join(RAW_DIR, 'api-items.json'), JSON.stringify(itemsOut, null, 2) + '\n');
  console.log(`Wrote data/raw/api-heroes.json (${heroes.length} heroes) and data/raw/api-items.json (${items.length} items) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (stats.failed.length) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

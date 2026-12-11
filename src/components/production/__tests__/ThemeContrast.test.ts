import { describe, expect, it } from 'vitest';
import css from '../../../index.css?raw';
import tailwindTheme from 'tailwindcss/theme.css?raw';
import orderHeader from '../../orders/OrderHeader.tsx?raw';
import breadcrumbs from '../../ui/Breadcrumbs.tsx?raw';
import finishCancel from '../../orders/FinishCancelControl.tsx?raw';
import productionLayout from '../ProductionLayout.tsx?raw';
import pathStrip from '../PathStrip.tsx?raw';
import heldNotice from '../HeldNotice.tsx?raw';

/** Contrast on the floor, both themes (Clayton's Deploy 5 walk, 8 Dec 2026:
 * in the dark view the order number and the breadcrumb's last item were
 * dark-on-dark, and the Finish cancelling panel's cream carried the floor's
 * near-white ink). This reads index.css and resolves each token to its colour
 * in each theme (a token may name another token or a Tailwind palette
 * colour), then checks each text token against the background it sits on:
 * WCAG AA, 4.5:1 for body text and 3:1 for large text (the order number is
 * 20px bold). It checks the tokens, not the pixels: whether the page looks
 * right is a person's walk. */

// ---- the tokens, per theme ----

function blockAfter(source: string, selector: string): string {
  const start = source.indexOf(selector);
  if (start < 0) throw new Error(`no ${selector}`);
  const open = source.indexOf('{', start);
  return source.slice(open + 1, source.indexOf('}', open));
}

function declarations(block: string, prefix: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of block.matchAll(new RegExp(`--(${prefix}[a-z0-9-]+):\\s*([^;]+);`, 'g'))) out.set(m[1], m[2].trim());
  return out;
}

const lightTokens = declarations(blockAfter(css, '.production-root {'), 'sg-');
const darkOverrides = declarations(blockAfter(css, '.production-root[data-theme="dark"] {'), 'sg-');
const mediaSection = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
const mediaOverrides = declarations(blockAfter(mediaSection, '.production-root:not([data-theme="light"]) {'), 'sg-');
const THEMES = { light: lightTokens, dark: new Map([...lightTokens, ...darkOverrides]) } as const;
type Theme = keyof typeof THEMES;

/** Tailwind's palette: this app's @theme first, then Tailwind's own. */
const palette = new Map([
  ...declarations(blockAfter(tailwindTheme, '@theme default'), 'color-'),
  ...declarations(blockAfter(css, '@theme {'), 'color-'),
]);

// ---- colour arithmetic: oklch to sRGB, WCAG luminance and ratio ----

type Rgb = [number, number, number];

function fromHex(hex: string): Rgb {
  const h = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255) as Rgb;
}

function fromOklch(value: string): Rgb {
  const [l, c, h] = value.replace(/^oklch\(|\)$/g, '').split(/\s+/).map((part) => (part.endsWith('%') ? parseFloat(part) / 100 : parseFloat(part)));
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ].map((x) => Math.min(1, Math.max(0, x)));
  return linear.map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) as Rgb;
}

/** A token's colour in a theme, following var() through tokens and the palette. */
function colourOf(value: string, theme: Theme, depth = 0): Rgb {
  if (depth > 8) throw new Error(`a token loop at ${value}`);
  const v = value.trim();
  const ref = /^var\(--([a-z0-9-]+)\)$/.exec(v);
  if (ref) {
    const name = ref[1];
    const next = name.startsWith('sg-') ? THEMES[theme].get(name) : palette.get(name);
    if (next === undefined) throw new Error(`--${name} is not defined (${theme})`);
    return colourOf(next, theme, depth + 1);
  }
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) return fromHex(v);
  if (v.startsWith('oklch(')) return fromOklch(v);
  throw new Error(`not a colour this test reads: ${v}`);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function ratio(text: string, background: string, theme: Theme): number {
  return contrast(colourOf(`var(--${text})`, theme), colourOf(`var(--${background})`, theme));
}

// ---- the pairs on the screen ----

const BODY = 4.5;
const LARGE = 3;

type Pair = { where: string; text: string; background: string; min: number; themes: Theme[] };
const BOTH: Theme[] = ['light', 'dark'];

const PAIRS: Pair[] = [
  { where: 'the order number (20px bold)', text: 'sg-shared-heading', background: 'sg-page', min: LARGE, themes: BOTH },
  { where: "the breadcrumb's last item", text: 'sg-shared-strong', background: 'sg-page', min: BODY, themes: BOTH },
  { where: 'Finish cancelling: the intro line and the plan', text: 'sg-ink', background: 'sg-shared-warn-panel', min: BODY, themes: BOTH },
  { where: 'Finish cancelling: the reason label and the hint', text: 'sg-shared-muted', background: 'sg-shared-warn-panel', min: BODY, themes: BOTH },
  { where: 'Finish cancelling: a refusal', text: 'sg-shared-danger', background: 'sg-shared-warn-panel', min: BODY, themes: BOTH },
  { where: 'Finish cancelling and "What is left": the button label', text: 'sg-ink', background: 'sg-shared-button', min: BODY, themes: BOTH },
  { where: 'Finish cancelling: a plan read refused', text: 'sg-shared-danger', background: 'sg-page', min: BODY, themes: BOTH },
  { where: 'Finish cancelling: nothing left', text: 'sg-shared-muted-2', background: 'sg-page', min: BODY, themes: BOTH },
  { where: 'Cancelling finished: the line', text: 'sg-shared-ok-ink', background: 'sg-shared-ok-panel', min: BODY, themes: BOTH },
  { where: 'Cancelling finished: what was done', text: 'sg-ink', background: 'sg-shared-ok-panel', min: BODY, themes: BOTH },
  { where: "the path strip's current step", text: 'sg-surface', background: 'sg-stem', min: BODY, themes: BOTH },
  { where: "the held notice's link", text: 'sg-stem', background: 'sg-surface', min: BODY, themes: BOTH },
  // The side menu: white on teak in both themes (PR B; PR A fixed the dark view only).
  { where: 'the side menu: the shop name', text: 'sg-nav-title', background: 'sg-nav-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: the current item', text: 'sg-nav-title', background: 'sg-nav-active-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: an item', text: 'sg-nav-item', background: 'sg-nav-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: a note', text: 'sg-nav-note', background: 'sg-nav-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: its own text', text: 'sg-nav-text', background: 'sg-nav-bg', min: BODY, themes: BOTH },
];

/** The shared screens read `var(--sg-shared-x, var(--color-y))`: in the light
 * theme the token must be that same palette colour, so nothing there moves. */
function sharedFallbacks(): [token: string, fallback: string][] {
  const found = new Map<string, string>();
  for (const source of [orderHeader, breadcrumbs, finishCancel]) {
    for (const m of source.matchAll(/var\(--(sg-shared-[a-z0-9-]+),var\(--(color-[a-z0-9-]+)\)\)/g)) found.set(m[1], m[2]);
  }
  return [...found];
}

describe('the floor theme: contrast on the order page, the batch path and the menu', () => {
  it.each(BOTH)('%s: each text reaches its minimum on what it sits on', (theme) => {
    const failures = PAIRS.filter((p) => p.themes.includes(theme))
      .map((p) => ({ ...p, r: ratio(p.text, p.background, theme) }))
      .filter((p) => p.r < p.min)
      .map((p) => `${p.where}: ${p.text} on ${p.background} ${p.r.toFixed(2)}:1 (needs ${p.min}:1)`);
    expect(failures).toEqual([]);
  });

  it('the shared screens are unchanged in the light theme: each token is the palette colour they fall back to', () => {
    const pairs = sharedFallbacks();
    expect(pairs.length).toBeGreaterThanOrEqual(12);
    for (const [token, fallback] of pairs) expect(`${token} = ${lightTokens.get(token)}`).toBe(`${token} = var(--${fallback})`);
  });

  it('every floor token these screens name is defined, in both themes', () => {
    const named = new Set<string>();
    for (const source of [orderHeader, breadcrumbs, finishCancel, productionLayout, pathStrip, heldNotice]) {
      for (const m of source.matchAll(/var\(--(sg-[a-z0-9-]+)/g)) named.add(m[1]);
    }
    expect(named.has('sg-stem')).toBe(true);
    const missing = [...named].filter((t) => !lightTokens.has(t));
    expect(missing).toEqual([]);
  });

  it('the dark view is the same whether the system or the person chose it', () => {
    expect(Object.fromEntries(mediaOverrides)).toEqual(Object.fromEntries(darkOverrides));
  });

  it("reads colours as WCAG does: black on white 21:1, white on #767676 4.54:1, Tailwind's white is white", () => {
    expect(contrast(fromHex('#000000'), fromHex('#ffffff'))).toBeCloseTo(21, 5);
    expect(contrast(fromHex('#ffffff'), fromHex('#767676'))).toBeCloseTo(4.54, 2);
    expect(contrast(colourOf('var(--color-white)', 'light'), fromHex('#ffffff'))).toBeCloseTo(1, 5);
  });
});

// ---- PR B: the order page's palette classes, read through the class map ----

const MAP_RULE = /^\.production-root \.production-tokens :is\(([^)]*)\)(:hover)?(?: > :not\(:last-child\))? \{ (color|background-color|border-color): var\(--(sg-[a-z0-9-]+)\); \}$/;

const classToToken = new Map<string, { property: string; token: string }>();
for (const line of css.split('\n')) {
  if (!line.startsWith('.production-root .production-tokens')) continue;
  const m = MAP_RULE.exec(line);
  if (!m) throw new Error(`a production-tokens rule this test cannot read: ${line}`);
  for (const raw of m[1].split(',')) {
    const name = raw.trim().replace(/^\./, '').replace(/\\(.)/g, '$1');
    if (m[2] && !name.startsWith('hover:')) throw new Error(`a :hover rule maps a non-hover class: ${name}`);
    classToToken.set(name, { property: m[3], token: m[4] });
  }
}

const sources = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/__tests__/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ENTRY_PAGES = [
  '/src/pages/PrinterOrderDetailPage.tsx',
  '/src/pages/production/BatchPage.tsx',
  '/src/pages/production/BatchesPage.tsx',
  '/src/pages/production/PushOutConfirmPage.tsx',
  '/src/components/production/ProductionLayout.tsx',
];

/** The header's menus sit on the header's fixed brand ink in both themes and
 * carry their own fixed light dropdown; they are not on the themed page. */
const HEADER_FILES = new Set(['/src/components/layout/AccountMenu.tsx', '/src/components/layout/HelpLink.tsx']);

function resolveImport(from: string, spec: string): string | null {
  const parts = from.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  const base = parts.join('/');
  for (const candidate of [`${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`, base]) {
    if (candidate in sources) return candidate;
  }
  return null;
}

function pageFiles(): string[] {
  const seen = new Set<string>();
  const stack = [...ENTRY_PAGES];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file) || HEADER_FILES.has(file)) continue;
    // Another page imported for a helper (BatchesPage reads channelLabel from
    // AllChannelOrdersPage) is not rendered here; its screens are not read.
    if (file.startsWith('/src/pages/') && !ENTRY_PAGES.includes(file)) continue;
    seen.add(file);
    for (const m of sources[file].matchAll(/(?:from|import)\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const next = resolveImport(file, m[1]);
      if (next) stack.push(next);
    }
  }
  return [...seen].sort();
}

const files = pageFiles();

const PALETTE = 'white|black|gray|slate|zinc|stone|neutral|red|green|amber|yellow|blue|sky|emerald|orange|indigo|purple|teal|lime|rose|pink|cyan|violet|fuchsia|brand-dark|brand-light|teak-dark|teak-light|teak|bark|wood|coral|gold';
const PALETTE_CLASS = new RegExp(
  `(?<![\\w-])((?:[a-z-]+:)*(?:text|bg|border|divide|ring|placeholder|from|to|fill|stroke|outline|accent|caret|decoration)-(?:${PALETTE})(?:-\\d{2,3})?(?:\\/\\d+)?)(?![\\w-])`,
  'g',
);

/** Palette classes in these files that never render inside the floor's
 * themed page: SiteFooter's dark tone (the landing page's), not the floor's. */
const NEVER_ON_THE_FLOOR = new Set(['hover:text-white']);

/** Text that sits on the page, a card, or a tinted panel. */
const TEXT = ['sg-ink', 'sg-muted', 'sg-muted-2', 'sg-pill-ink', 'sg-warn', 'sg-danger', 'sg-ok', 'sg-ok-2', 'sg-info', 'sg-accent2', 'sg-orange', 'sg-teal', 'sg-cyan', 'sg-stem', 'sg-brand-stem'];
/** The page, cards and tinted panels that text sits on. */
const BACKGROUNDS = ['sg-page', 'sg-surface', 'sg-surface-2', 'sg-surface-3', 'sg-warn-bg', 'sg-warn-bg-2', 'sg-danger-bg', 'sg-danger-bg-2', 'sg-danger-tint', 'sg-ok-bg', 'sg-info-bg', 'sg-accent2-bg', 'sg-orange-bg', 'sg-teal-bg', 'sg-cyan-bg', 'sg-pill', 'sg-paper-3'];
/** Solid fills and the one text token each carries (a primary button, the
 * current step on the path strip, a pressed toggle). */
const SOLID_PAIRS: [text: string, background: string][] = [
  ['sg-surface', 'sg-ok'],
  ['sg-surface', 'sg-ok-2'],
  ['sg-surface', 'sg-danger'],
  ['sg-surface', 'sg-stem'],
  ['sg-surface', 'sg-brand-stem'],
];
/** Tokens no text is drawn in or on: rules, borders, bars, the modal scrim, a font. */
const NOT_TEXT = new Set(['sg-line', 'sg-line-2', 'sg-line-3', 'sg-ok-line', 'sg-warn-line', 'sg-danger-line', 'sg-warn-strong', 'sg-brand-leaf', 'sg-overlay', 'sg-shadow', 'sg-mono', 'sg-shared-ok-panel-line', 'sg-shared-warn-panel-line', 'sg-shared-button-line', 'sg-shared-input-line']);
/** Named in these files, drawn on none of these pages: ProductionLayout's
 * `colors` export, and NotePlacedLines' dark tone (the floor station's). */
const NOT_DRAWN_HERE = new Set(['sg-brand-teak', 'sg-paper']);
/** Checked pair by pair above (PAIRS). */
const CHECKED_ABOVE = new Set(PAIRS.flatMap((p) => [p.text, p.background]));

const classified = new Set([...TEXT, ...BACKGROUNDS, ...SOLID_PAIRS.flat(), ...NOT_TEXT, ...NOT_DRAWN_HERE, ...CHECKED_ABOVE]);

describe('the floor theme: the order and batch pages through the class map (PR B)', () => {
  it('reads the pages and the map (a guard on the guard)', () => {
    expect(files).toEqual(expect.arrayContaining(ENTRY_PAGES));
    expect(files).toContain('/src/components/orders/OrderLinesPanel.tsx');
    expect(classToToken.size).toBeGreaterThan(50);
  });

  it('every palette class on these pages reads a floor token', () => {
    const unmapped: string[] = [];
    for (const file of files) {
      for (const m of sources[file].matchAll(PALETTE_CLASS)) {
        if (!classToToken.has(m[1]) && !NEVER_ON_THE_FLOOR.has(m[1])) unmapped.push(`${file}: ${m[1]}`);
      }
    }
    expect([...new Set(unmapped)]).toEqual([]);
  });

  it('every token these pages name is defined, and has a role here', () => {
    const named = new Set<string>();
    for (const file of files) for (const m of sources[file].matchAll(/var\(--(sg-[a-z0-9-]+)/g)) named.add(m[1]);
    for (const { token } of classToToken.values()) named.add(token);
    expect([...named].filter((t) => t !== 'sg-mono' && !lightTokens.has(t))).toEqual([]);
    expect([...named].filter((t) => !classified.has(t))).toEqual([]);
  });

  it.each(BOTH)('%s: every text token on every background reaches 4.5:1', (theme) => {
    const failures: string[] = [];
    for (const text of TEXT) {
      for (const background of BACKGROUNDS) {
        const r = ratio(text, background, theme);
        if (r < BODY) failures.push(`${text} on ${background}: ${r.toFixed(2)}:1`);
      }
    }
    expect(failures).toEqual([]);
  });

  it.each(BOTH)('%s: the solid fills reach 4.5:1', (theme) => {
    const failures = SOLID_PAIRS.map(([text, background]) => [text, background, ratio(text, background, theme)] as const)
      .filter(([, , r]) => r < BODY)
      .map(([text, background, r]) => `${text} on ${background}: ${r.toFixed(2)}:1`);
    expect(failures).toEqual([]);
  });
});

// ---- The order page's status pills (Clayton, 11 Dec 2026): each pill's
// text on its own background at 4.5:1, and the ten statuses whose pills
// shared a colour through the map now each read their own. ----

/** The pill maps as OrderHeader writes them: status -> "bg-… text-…". */
function pillClasses(mapName: string): Map<string, { bg: string; text: string }> {
  const source = sources['/src/components/orders/OrderHeader.tsx'];
  const start = source.indexOf(`const ${mapName}`);
  const body = source.slice(start, source.indexOf('};', start));
  const pills = new Map<string, { bg: string; text: string }>();
  for (const m of body.matchAll(/(\w+): "(bg-[^\s"]+) (text-[^\s"]+)"/g)) pills.set(m[1], { bg: m[2], text: m[3] });
  return pills;
}

const ORDER_STATUS = pillClasses('STATUS_COLORS');
const PRODUCTION_STATUS = pillClasses('PRODUCTION_STATUS_COLORS');

function pillTokens(pill: { bg: string; text: string }): { background: string; text: string } {
  const background = classToToken.get(pill.bg)?.token;
  const text = classToToken.get(pill.text)?.token;
  if (!background || !text) throw new Error(`a pill class the map does not read: ${pill.bg} ${pill.text}`);
  return { background, text };
}

function pillKey(pill: { bg: string; text: string }, theme: Theme): string {
  const { background, text } = pillTokens(pill);
  return `${colourOf(`var(--${text})`, theme).join()}|${colourOf(`var(--${background})`, theme).join()}`;
}

/** Within one set, every status resolves to its own colour pair. Statuses the
 * source gives the very same pill (shipped and delivered: Clayton's
 * "shipped-delivered") count as one. */
function sharedWithinSet(map: Map<string, { bg: string; text: string }>, theme: Theme): string[] {
  const byKey = new Map<string, { classes: string; status: string }>();
  const clashes: string[] = [];
  for (const [status, pill] of map) {
    const classes = `${pill.bg} ${pill.text}`;
    const key = pillKey(pill, theme);
    const first = byKey.get(key);
    if (first && first.classes !== classes) clashes.push(`${status} = ${first.status}`);
    else if (!first) byKey.set(key, { classes, status });
  }
  return clashes;
}

/** Clayton (11 Dec 2026 15:32): "give the five status-pill pairs distinct colours". */
const CLAYTONS_PAIRS: [label: string, map: Map<string, { bg: string; text: string }>, a: string, b: string][] = [
  ['pending approval / quality check', ORDER_STATUS, 'pending_approval', 'quality_check'],
  ['approved / shipped-delivered', ORDER_STATUS, 'approved', 'shipped'],
  ['received / quality check', PRODUCTION_STATUS, 'received', 'quality_check'],
  ['in prepress / finishing', PRODUCTION_STATUS, 'in_prepress', 'finishing'],
  ['ready to ship / picked up', PRODUCTION_STATUS, 'ready_to_ship', 'picked_up'],
];

function pill(map: Map<string, { bg: string; text: string }>, status: string): { bg: string; text: string } {
  const found = map.get(status);
  if (!found) throw new Error(`no pill for ${status}`);
  return found;
}

describe("the floor theme: the order page's status pills", () => {
  it('reads both pill maps', () => {
    expect(ORDER_STATUS.size).toBeGreaterThanOrEqual(9);
    expect(PRODUCTION_STATUS.size).toBeGreaterThanOrEqual(8);
  });

  it.each(BOTH)('%s: within the order statuses, every status has its own colour pair', (theme) => {
    expect(sharedWithinSet(ORDER_STATUS, theme)).toEqual([]);
  });

  it.each(BOTH)('%s: within the production statuses, every status has its own colour pair', (theme) => {
    expect(sharedWithinSet(PRODUCTION_STATUS, theme)).toEqual([]);
  });

  it.each(BOTH)("%s: Clayton's five pairs are each distinct", (theme) => {
    for (const [label, map, a, b] of CLAYTONS_PAIRS) {
      expect(pillKey(pill(map, a), theme), label).not.toBe(pillKey(pill(map, b), theme));
    }
  });

  it.each(BOTH)('%s: every pill reaches 4.5:1 for its text', (theme) => {
    const failures: string[] = [];
    for (const [name, map] of [['status', ORDER_STATUS], ['production', PRODUCTION_STATUS]] as const) {
      for (const [status, p] of map) {
        const { background, text } = pillTokens(p);
        const r = ratio(text, background, theme);
        if (r < BODY) failures.push(`${name} ${status}: ${text} on ${background} ${r.toFixed(2)}:1`);
      }
    }
    expect(failures).toEqual([]);
  });
});

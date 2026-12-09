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
  // The side menu: the dark view is fixed; the light view is as it was
  // (ruling 8 Dec 2026) and its items and notes stay under 4.5:1 there.
  { where: 'the side menu: the shop name', text: 'sg-nav-title', background: 'sg-nav-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: the current item', text: 'sg-nav-title', background: 'sg-nav-active-bg', min: BODY, themes: BOTH },
  { where: 'the side menu: an item', text: 'sg-nav-item', background: 'sg-nav-bg', min: BODY, themes: ['dark'] },
  { where: 'the side menu: a note', text: 'sg-nav-note', background: 'sg-nav-bg', min: BODY, themes: ['dark'] },
  { where: 'the side menu: its own text', text: 'sg-nav-text', background: 'sg-nav-bg', min: BODY, themes: ['dark'] },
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

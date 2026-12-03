/** Lanes in plain words (fulfillment lanes design, 3 Dec 2026; L11: no raw
 * codes on screen, `plainWords.ts`). A lane is how a line is fulfilled; the
 * channel is where the order came from. One mapping for every screen that
 * names a lane: All Channel Orders, the batch page, the lane-route settings. */

/** The lanes the server knows, in the order screens list them. */
export const LANES = ['press_run', 'stocked_goods', 'custom_job'] as const;
export type Lane = (typeof LANES)[number];

export const LANE_WORDS: Record<Lane, string> = {
  press_run: 'Press run',
  stocked_goods: 'Stocked goods',
  custom_job: 'Custom job',
};

/** What each lane means, in a sentence (the settings screen shows it). */
export const LANE_SENTENCES: Record<Lane, string> = {
  press_run: 'Printed cards ganged on one sheet with other orders.',
  stocked_goods: 'Finished stock from the shelf: pick and pack, no art.',
  custom_job: 'A one-off made in house or with a vendor step: one job per line.',
};

export function isLane(code: string | null | undefined): code is Lane {
  return (LANES as readonly string[]).includes(code ?? '');
}

/** A lane's words from its code. A code this screen does not know yet reads
 * as words too (underscores to spaces, first letter capital) — never the raw
 * code. Empty reads as `empty`. */
export function laneWords(code: string | null | undefined, empty = '—'): string {
  const value = (code ?? '').trim();
  if (!value) return empty;
  if (isLane(value)) return LANE_WORDS[value];
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The lane a row of All Channel Orders shows, from the stored lane: a
 * known lane as it is; empty (a line written before the lane column, or a
 * Taylor pool row the server labels '' for a press run) reads as a press
 * run, as it always has; any other code is kept so its words still show. */
export function rowLane(code: string | null | undefined): string {
  const value = (code ?? '').trim();
  return value === '' ? 'press_run' : value;
}

/** The floor's known station names (backend `StationName`; placeholders
 * until Andrew confirms them, 7 Dec 2026). The server refuses any other. */
export const STATION_NAMES = ['Prepress', 'Press', 'Cut', 'Pack', 'Pick'] as const;

/** The lanes a route map carries, known lanes first in their order, then any
 * other the server sent. */
export function lanesOf(routes: Record<string, string[]> | null | undefined): string[] {
  const keys = Object.keys(routes ?? {});
  return [...LANES.filter((l) => keys.includes(l)), ...keys.filter((k) => !isLane(k)).sort()];
}

/** A route in words: "Prepress → Press → Pack". */
export function routeWords(steps: readonly string[]): string {
  return steps.length ? steps.join(' → ') : 'no steps';
}

/** The routes as a map, lane code → station names in order. */
export type LaneRouteMap = Record<string, string[]>;

/** The lanes whose route differs between what is saved and the draft. */
export function changedLanes(saved: LaneRouteMap, draft: LaneRouteMap): string[] {
  return lanesOf(draft).filter((lane) => (saved[lane] ?? []).join('|') !== (draft[lane] ?? []).join('|'));
}

/** A step moved one place earlier (-1) or later (1); unchanged at an end. */
export function moveStep(steps: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= steps.length) return steps;
  const next = [...steps];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

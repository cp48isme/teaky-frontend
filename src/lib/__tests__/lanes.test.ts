import { describe, expect, it } from 'vitest';
import { LANES, LANE_WORDS, laneWords, lanesOf, rowLane, routeWords } from '../lanes';
import { channelWords, forbiddenWordsIn } from '../plainWords';

/** Lanes in plain words (fulfillment lanes design, L11, 3 Dec 2026): one
 * mapping, every lane, never a raw code. */

describe('lane words', () => {
  it('every lane reads as words and none trips the plain-words rule', () => {
    expect(LANES.map((l) => laneWords(l))).toEqual(['Press run', 'Stocked goods', 'Custom job']);
    for (const lane of LANES) {
      expect(forbiddenWordsIn(LANE_WORDS[lane])).toEqual([]);
      expect(forbiddenWordsIn(laneWords(lane))).toEqual([]);
    }
  });

  it('an empty lane reads as the placeholder, and an unknown code still reads as words', () => {
    expect(laneWords(null)).toBe('—');
    expect(laneWords('')).toBe('—');
    expect(laneWords('supplier_apparel')).toBe('Supplier apparel');
    expect(forbiddenWordsIn(laneWords('supplier_apparel'))).toEqual([]);
  });

  it('the raw custom job code is a forbidden word on screen, and the channel words say it plainly', () => {
    expect(forbiddenWordsIn('lane custom_job').map((f) => f.found)).toEqual(['custom_job']);
    expect(channelWords('custom_job')).toBe('custom job');
  });

  it('a row lane keeps a known code and reads an empty one as a press run (as before)', () => {
    expect(rowLane('custom_job')).toBe('custom_job');
    expect(rowLane('stocked_goods')).toBe('stocked_goods');
    expect(rowLane(null)).toBe('press_run');
    expect(rowLane('')).toBe('press_run');
  });

  it('lanes of a route map list the known lanes first, in order', () => {
    expect(lanesOf({ stocked_goods: ['Pick'], zeta_lane: ['Pack'], custom_job: ['Pack'], press_run: ['Press'] })).toEqual(['press_run', 'stocked_goods', 'custom_job', 'zeta_lane']);
    expect(lanesOf(undefined)).toEqual([]);
    expect(routeWords(['Prepress', 'Press', 'Pack'])).toBe('Prepress → Press → Pack');
    expect(routeWords([])).toBe('no steps');
  });
});

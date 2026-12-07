import { describe, expect, it } from 'vitest';
import { hiddenByFilters } from '../batchesList';
import type { BatchSummary } from '../../types/production';

/** Clayton's walk on Deploy 3 (7 Dec 2026), item 5: a search names the filter
 * hiding what it found. */

const b = (n: number, tags: string[] = []) => ({ unit_id: `u${n}`, batch_number: n, tags }) as unknown as BatchSummary;
const all = [b(113), b(114, ['Rush']), b(201)];
const startsWith113or114 = (x: BatchSummary) => String(x.batch_number).startsWith('11');

describe('hiddenByFilters', () => {
  it('names the Show filter when a match is outside the section', () => {
    const h = hiddenByFilters({ all, searching: true, matches: startsWith113or114, inSection: (x) => x.batch_number === 113, passesTags: () => true, show: 'Held' })!;
    expect(h.text).toBe('1 batch matches but is hidden by the Held filter.');
  });

  it('names the tag filter, and both when both hide', () => {
    expect(hiddenByFilters({ all, searching: true, matches: startsWith113or114, inSection: () => true, passesTags: (x) => !(x.tags ?? []).includes('Rush'), show: 'All' })!.text).toBe('1 batch matches but is hidden by the tag filter.');
    expect(hiddenByFilters({ all, searching: true, matches: () => true, inSection: (x) => x.batch_number === 113, passesTags: (x) => !(x.tags ?? []).includes('Rush'), show: 'Open' })!.text).toBe('2 batches match but are hidden by the Open filter and the tag filter.');
  });

  it('says nothing when nothing typed, or nothing that matches is hidden', () => {
    expect(hiddenByFilters({ all, searching: false, matches: () => true, inSection: () => false, passesTags: () => true, show: 'Open' })).toBeNull();
    expect(hiddenByFilters({ all, searching: true, matches: startsWith113or114, inSection: () => true, passesTags: () => true, show: 'Open' })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { taylorDiffSentence, taylorDiffsByLine } from '../pages/production/AllChannelOrdersPage';
import type { TaylorPoolLine } from '../types/production';

/** W17 (Clayton, 7 Dec 2026): a re-pull that differs from the written line is
 * said in words on the written row; nothing is changed by the pull. */
const line = (over: Partial<TaylorPoolLine>): TaylorPoolLine =>
  ({ id: 'p1', line_item_id: 'li-1', canonical_state: 'written', ...over }) as unknown as TaylorPoolLine;

describe('W17: Taylor differs from what was written', () => {
  it('says each differing field, with the written value, and that the order is unchanged', () => {
    expect(taylorDiffSentence([{ field: 'quantity', taylor: '7', written: '5' }])).toBe(
      'Taylor now shows quantity 7 (written 5). The order is unchanged; check and correct it by hand if needed.',
    );
  });
  it('says nothing when it matches, or when an older backend sends no field', () => {
    expect(taylorDiffSentence([])).toBeNull();
    expect(taylorDiffSentence(undefined)).toBeNull();
  });
  it('maps only written lines that differ', () => {
    const byLine = taylorDiffsByLine([
      line({ differs_from_written: [{ field: 'pack', taylor: '500', written: '250' }] }),
      line({ id: 'p2', line_item_id: 'li-2', differs_from_written: [] }),
      line({ id: 'p3', line_item_id: null, differs_from_written: [{ field: 'quantity', taylor: '2', written: '1' }] }),
    ]);
    expect([...byLine.keys()]).toEqual(['li-1']);
    expect(byLine.get('li-1')).toContain('pack 500 (written 250)');
  });
});

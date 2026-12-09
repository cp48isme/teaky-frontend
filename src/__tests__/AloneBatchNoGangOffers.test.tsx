import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import BatchesTable from '../components/production/BatchesTable';
import { halfBatchOffered, offeredBatchActions } from '../lib/batchActions';
import type { BatchSummary } from '../types/production';
import { serverOpen } from './fixtures/batchState';

/** Fable (9 Dec 2026, "40 of 24"): a batch Push alone made runs as many
 * sheets as it needs; 24 positions is a gang's measure. So it is never
 * offered a half batch or a short run, and its row shows no fill bar (a
 * dash), even under-full at 12 positions or fewer. */

const batch = (over: Partial<BatchSummary>): BatchSummary => ({
  ...serverOpen(over.used ?? 9, over.capacity ?? 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', stock: '80#', channel: 'press_run',
  used: 9, capacity: 24, blanks: 15, full: false, orders: 1, lines: 2, channels: ['press_run'], oldest_line_ref: 'W1', oldest_line_age_seconds: 100,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1', 'l2'], tags: [], ...over,
});

describe('a Push-alone batch', () => {
  it('under-full at 12 or fewer positions is offered neither a half batch nor a short run; a gang batch the same size is', () => {
    for (const used of [1, 9, 12]) {
      const gang = batch({ used, blanks: 24 - used });
      const alone = batch({ used, blanks: 24 - used, pushed_alone: true });
      expect(halfBatchOffered(gang)).toBe(true);
      expect(offeredBatchActions(gang, gang).halfBatch).toBe(true);
      expect(offeredBatchActions(gang, gang).proposeShortRun).toBe(true);
      expect(halfBatchOffered(alone)).toBe(false);
      expect(offeredBatchActions(alone, alone).halfBatch).toBe(false);
      expect(offeredBatchActions(alone, alone).proposeShortRun).toBe(false);
    }
  });

  it("shows a dash in its row's fill cell; a gang batch shows its bar", () => {
    render(
      <MemoryRouter>
        <BatchesTable
          batches={[batch({ unit_id: 'u-alone', batch_number: 101, pushed_alone: true }), batch({ unit_id: 'u-gang', batch_number: 102 })]}
          readOnly
          shopTags={[]}
          onTagsWritten={() => {}}
          sort={{ key: 'oldest', direction: 'desc' }}
          onSort={() => {}}
        />
      </MemoryRouter>,
    );
    const [first, second] = screen.getAllByTestId('batch-row');
    const cells = [first, second].map((row) => within(row).getByTestId('batch-fill'));
    const byNumber = Object.fromEntries([first, second].map((row, i) => [row.textContent?.includes('101') ? 'alone' : 'gang', cells[i]]));
    expect(byNumber.alone).toHaveTextContent('—');
    expect(byNumber.alone.querySelector('div')).toBeNull();
    expect(byNumber.gang).toHaveTextContent('');
    expect(byNumber.gang.querySelector('div')).not.toBeNull();
  });
});

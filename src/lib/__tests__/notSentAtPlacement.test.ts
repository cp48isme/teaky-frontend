import { describe, expect, it } from 'vitest';
import { NOT_SENT_HEADLINE, NOT_SENT_LABEL, unitHeadline, unitStateLabel } from '../releaseUnitCopy';
import type { ReleaseUnit } from '../../types/releaseUnit';

/** Clayton's walk on Deploy 3 (7 Dec 2026), item 6: "Sent at placement" and
 * "This job went to DocketManager at placement" only when a DocketManager
 * order number really exists on the job. */

const ref = (value: string) => ({ id: 'r1', system: 'docketmanager', kind: 'order_number', value, is_identity: true, source: 'push_response', asserted_by_id: null, asserted_at: '2026-12-05T00:00:00Z' });
const job = (over: Partial<ReleaseUnit> = {}): ReleaseUnit =>
  ({
    id: 'u1', organization_id: 'o', portal_id: 'p', source_order_id: 'ord', kind: 'production', formation: 'single', channel: 'portal', ordinal: 3,
    partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: 'J-3',
    references: [], subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null, cancel_reason: null, line_item_ids: [], holds: [],
    created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z', ...over,
  }) as ReleaseUnit;

describe('sent at placement only with a Docket number', () => {
  it('no Docket number: not sent, in both the label and the headline', () => {
    expect(unitStateLabel(job())).toBe(NOT_SENT_LABEL);
    expect(unitHeadline(job())).toBe(NOT_SENT_HEADLINE);
    expect(unitStateLabel(job())).not.toMatch(/at placement/);
    expect(unitHeadline(job())).not.toMatch(/at placement/);
  });

  it('a recorded Docket number: sent at placement, naming the number', () => {
    const sent = job({ references: [ref('86012')] as never });
    expect(unitStateLabel(sent)).toBe('Sent at placement');
    expect(unitHeadline(sent)).toBe('This job went to DocketManager at placement as order 86012.');
  });

  it('a reference that is not the Docket order number does not count', () => {
    const other = job({ references: [{ ...ref('PO-1'), kind: 'purchase_order_number', is_identity: false }] as never });
    expect(unitStateLabel(other)).toBe(NOT_SENT_LABEL);
  });
});

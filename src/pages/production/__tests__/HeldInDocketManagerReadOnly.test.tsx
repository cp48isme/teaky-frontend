import { describe, expect, it } from 'vitest';
import { inDocketManagerWords } from '../../../lib/held';

/** Backend #467 (Clayton, 9 Dec 2026, relayed by Fable): a read-only sign-in
 * reads that a DocketManager number was recorded, never who recorded it — the
 * server sends recorded_by as null, and the row says the number alone. */

describe('inDocketManagerWords for a read-only sign-in', () => {
  it('names the number and no recorder when the server sends none', () => {
    const words = inDocketManagerWords({ in_docketmanager: { docket_order_number: '91111', recorded_by: null } });
    expect(words).toBe('In DocketManager as #91111');
    expect(words).not.toContain('recorded by');
    expect(words).not.toContain('null');
  });

  it('still names the recorder for staff', () => {
    expect(inDocketManagerWords({ in_docketmanager: { docket_order_number: '91111', recorded_by: 'Alyssa Moore' } })).toBe('In DocketManager as #91111, recorded by Alyssa Moore');
  });
});

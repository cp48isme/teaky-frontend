import { describe, expect, it } from 'vitest';
import { payloadTitle } from '../PushOutConfirmPage';

/** Walk 30 Nov 2026: with Docket send OFF the payload block's title says so,
 * so the XML below it reads as a record on the batch, not as a send. */
describe('the Docket order block title', () => {
  it('names the batch and says recorded only when Docket send is OFF', () => {
    expect(payloadTitle({ batch_number: 101, docket_send_enabled: false })).toBe('Docket order for batch 101 — recorded only, send is OFF');
  });

  it('names the batch alone when Docket send is ON', () => {
    expect(payloadTitle({ batch_number: 101, docket_send_enabled: true })).toBe('Docket order for batch 101');
  });
});

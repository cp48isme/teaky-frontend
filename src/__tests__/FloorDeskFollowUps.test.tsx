import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderFollowUpsPanel from '../components/orders/OrderFollowUpsPanel';
import { clearSession, setSession } from '../api/client';
import { canCancelOrders } from '../lib/roles';

/** S2 (Fable's read of the rebase, 7 Dec 2026): closing a follow-up is
 * order:cancel's on the server (printer_admin, super_admin), so Desk never
 * meets a Mark done that answers 403. The order page passes
 * canClose={canCancelOrders()}; this renders the panel the same way. */

vi.mock('../api/orders', () => ({ markFollowUpDone: vi.fn() }));

const order = {
  id: 'o-1',
  follow_ups: [{ key: 'settle_payment', text: 'Payment to settle: settle it by hand.', done: false }],
};

function tokenWithRoles(roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`;
}
function signInAs(roles: string[]) {
  setSession({ access_token: tokenWithRoles(roles), token_type: 'bearer', expires_in: 900 });
}

beforeEach(() => localStorage.clear());
afterEach(() => clearSession());

describe('the follow-ups Mark done', () => {
  it('Desk reads the task with no Mark done', () => {
    signInAs(['order_desk']);
    render(<OrderFollowUpsPanel order={order} onChanged={() => {}} canClose={canCancelOrders()} />);
    expect(screen.getByTestId('follow-up-settle_payment')).toHaveTextContent('Payment to settle: settle it by hand.');
    expect(screen.queryByTestId('follow-up-open-settle_payment')).toBeNull();
    expect(screen.queryByRole('button', { name: /Mark done/ })).toBeNull();
  });
  it('an admin closes it', () => {
    signInAs(['printer_admin']);
    render(<OrderFollowUpsPanel order={order} onChanged={() => {}} canClose={canCancelOrders()} />);
    expect(screen.getByTestId('follow-up-open-settle_payment')).toBeInTheDocument();
  });
  it('order:cancel is the admin\'s, never Desk\'s or Floor\'s', () => {
    expect(canCancelOrders(['printer_admin'])).toBe(true);
    expect(canCancelOrders(['super_admin'])).toBe(true);
    expect(canCancelOrders(['order_desk'])).toBe(false);
    expect(canCancelOrders(['floor_worker'])).toBe(false);
  });
});

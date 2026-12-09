import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderTaxPanel from '../components/orders/OrderTaxPanel';
import { clearSession, setSession } from '../api/client';
import { canAnswerMoney, canSettleTax } from '../lib/roles';
import type { ReleaseUnit } from '../types/releaseUnit';

/** S2 (Clayton's word, 8 Dec 2026): settling a held order's tax is
 * tax:settle, the admin's; the desk answers price holds (pricing:answer) but
 * never settles tax. The panel's default reads the signed-in roles, as the
 * order page renders it. */

vi.mock('../api/orders', () => ({ settleOrderTax: vi.fn() }));

const held = {
  holds: [{ id: 'h-1', reason: 'tax_not_calculated', detail: 'tax could not be calculated: Stripe Tax answered an error (Timeout)', cleared_at: null }],
} as unknown as ReleaseUnit;
const order = { id: 'o-1', release_units: [held] };

function signInAs(roles: string[]) {
  const b64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  setSession({ access_token: `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`, token_type: 'bearer', expires_in: 900 });
}

beforeEach(() => localStorage.clear());
afterEach(() => clearSession());

describe('the tax settle control', () => {
  it('the admin sees the three ways to settle', () => {
    signInAs(['printer_admin']);
    render(<OrderTaxPanel order={order} onChanged={() => {}} />);
    expect(screen.getByTestId('tax-way-recalculate')).toBeInTheDocument();
    expect(screen.getByTestId('tax-way-enter')).toBeInTheDocument();
    expect(screen.getByTestId('tax-way-exempt')).toBeInTheDocument();
  });
  it('Desk reads why the order is held and gets no way to settle it', () => {
    signInAs(['order_desk']);
    render(<OrderTaxPanel order={order} onChanged={() => {}} />);
    expect(screen.getByTestId('order-tax')).toHaveTextContent('tax could not be calculated');
    expect(screen.queryByTestId('tax-way-recalculate')).toBeNull();
    expect(screen.queryByTestId('tax-way-enter')).toBeNull();
    expect(screen.queryByTestId('tax-way-exempt')).toBeNull();
  });
  it('tax:settle is the admin\'s; the desk still answers price holds', () => {
    expect(canSettleTax(['printer_admin'])).toBe(true);
    expect(canSettleTax(['super_admin'])).toBe(true);
    expect(canSettleTax(['order_desk'])).toBe(false);
    expect(canSettleTax(['floor_worker'])).toBe(false);
    expect(canAnswerMoney(['order_desk'])).toBe(true);
  });
});

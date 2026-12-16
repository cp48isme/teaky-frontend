import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import OrderLinesPanel from '../OrderLinesPanel';
import { anOrder } from './orderFixture';

/** The staff lines read the shop's "Allow price override" and the order's
 * invoice month once (16 Dec 2026), and offer Change price accordingly. */

const getPressRunConfigFull = vi.fn();
const getOrderCosts = vi.fn();
vi.mock('../../../api/production', () => ({ getPressRunConfigFull: () => getPressRunConfigFull() }));
vi.mock('../../../api/orderCosts', () => ({ getOrderCosts: (id: string) => getOrderCosts(id) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/roles')>()),
  currentRoles: () => ['order_desk'],
  canAnswerMoney: () => true,
}));

beforeEach(() => {
  getPressRunConfigFull.mockReset().mockResolvedValue({});
  getOrderCosts.mockReset().mockResolvedValue({ invoice_month: null });
});

describe('Change price on the staff order page', () => {
  it('is offered on an open order of a shop with the setting absent (on)', async () => {
    render(<OrderLinesPanel order={anOrder()} onChanged={vi.fn()} />);
    expect(await screen.findByTestId('line-price-open')).toBeEnabled();
    expect(getOrderCosts).toHaveBeenCalledWith('o1');
  });

  it('is disabled with the reason once the invoice month is set', async () => {
    getOrderCosts.mockResolvedValue({ invoice_month: '2026-12-01' });
    render(<OrderLinesPanel order={anOrder()} onChanged={vi.fn()} />);
    expect(await screen.findByTestId('line-price-blocked')).toHaveTextContent(
      "Order ORD-7001 has its invoice month set (December 2026), so its prices can't be changed.",
    );
    expect(screen.getByTestId('line-price-open')).toBeDisabled();
  });

  it('is disabled with the reason on a shipped order', async () => {
    render(<OrderLinesPanel order={anOrder({ status: 'shipped', shipped_at: '2026-12-15T10:00:00Z' })} onChanged={vi.fn()} />);
    expect(await screen.findByTestId('line-price-blocked')).toHaveTextContent("Order ORD-7001 has shipped, so its prices can't be changed.");
  });

  it('is not offered when the shop turned it off', async () => {
    getPressRunConfigFull.mockResolvedValue({ price_override_enabled: false });
    render(<OrderLinesPanel order={anOrder()} onChanged={vi.fn()} />);
    await screen.findByText('Parking Passes');
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('line-price-open')).toBeNull();
    expect(getPressRunConfigFull).toHaveBeenCalled();
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import OrderTaxPanel, { taxAmount } from '../OrderTaxPanel';
import type { ReleaseUnit } from '../../../types/releaseUnit';

/** Clayton, 7 Dec 2026 16:05: a held order's tax is settled one of three
 * ways (recalculate, enter with a reason, tax-exempt with a reason); never by
 * a note alone. */

const settleOrderTax = vi.fn((..._args: unknown[]) =>
  Promise.resolve({ order_id: 'o-1', way: 'enter', tax_amount: '5.00', total: '35.00', holds_closed: 1 }),
);
vi.mock('../../../api/orders', () => ({
  settleOrderTax: (...args: unknown[]) => settleOrderTax(...args),
}));

const held = {
  holds: [
    {
      id: 'h-1',
      reason: 'tax_not_calculated',
      detail: 'tax could not be calculated: Stripe Tax answered an error (Timeout)',
      cleared_at: null,
    },
  ],
} as unknown as ReleaseUnit;
const order = { id: 'o-1', release_units: [held] };

describe('OrderTaxPanel', () => {
  it('shows nothing without an open tax hold', () => {
    const cleared = { holds: [{ ...held.holds[0], cleared_at: '2026-12-07T22:00:00Z' }] } as unknown as ReleaseUnit;
    const { container } = render(<OrderTaxPanel order={{ id: 'o-1', release_units: [cleared] }} onChanged={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('says why and offers the three ways', () => {
    render(<OrderTaxPanel order={order} onChanged={() => {}} canSettle />);
    expect(screen.getByTestId('order-tax')).toHaveTextContent(
      'This order was placed, but tax could not be calculated: Stripe Tax answered an error (Timeout).',
    );
    expect(screen.getByTestId('tax-way-recalculate')).toHaveTextContent('Recalculate the tax');
    expect(screen.getByTestId('tax-way-enter')).toHaveTextContent('Enter the tax');
    expect(screen.getByTestId('tax-way-exempt')).toHaveTextContent('Tax-exempt');
  });

  it('recalculate sends no amount and no reason', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    render(<OrderTaxPanel order={order} onChanged={onChanged} canSettle />);
    await user.click(screen.getByTestId('tax-way-recalculate'));
    await user.click(screen.getByTestId('tax-settle'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(settleOrderTax).toHaveBeenLastCalledWith('o-1', { way: 'recalculate' });
  });

  it('entering the tax needs money and a reason of 3 characters or more', async () => {
    const user = userEvent.setup();
    render(<OrderTaxPanel order={order} onChanged={() => {}} canSettle />);
    await user.click(screen.getByTestId('tax-way-enter'));
    const save = screen.getByTestId('tax-settle');
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Tax amount'), '5.5x');
    expect(screen.getByText('Enter the tax in dollars, 0 or more (e.g. 12.50).')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Tax amount'));
    await user.type(screen.getByLabelText('Tax amount'), '5.5');
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Why'), ' from the rate table ');
    expect(save).toBeEnabled();
    await user.click(save);
    await waitFor(() =>
      expect(settleOrderTax).toHaveBeenLastCalledWith('o-1', { way: 'enter', amount: '5.50', reason: 'from the rate table' }),
    );
    expect(await screen.findByTestId('tax-message')).toHaveTextContent('Tax is $5.00; the hold is cleared.');
  });

  it('tax-exempt needs a reason and sends no amount', async () => {
    const user = userEvent.setup();
    render(<OrderTaxPanel order={order} onChanged={() => {}} canSettle />);
    await user.click(screen.getByTestId('tax-way-exempt'));
    expect(screen.getByTestId('tax-settle')).toBeDisabled();
    await user.type(screen.getByLabelText('Why'), 'certificate on file');
    await user.click(screen.getByTestId('tax-settle'));
    await waitFor(() =>
      expect(settleOrderTax).toHaveBeenLastCalledWith('o-1', { way: 'exempt', reason: 'certificate on file' }),
    );
  });

  it('a role without the pricing permission reads, with no actions', () => {
    render(<OrderTaxPanel order={order} onChanged={() => {}} canSettle={false} />);
    expect(screen.getByTestId('order-tax')).toHaveTextContent('tax could not be calculated');
    expect(screen.getByTestId('tax-ask-admin')).toHaveTextContent('Ask a shop admin to settle the tax.');
    expect(screen.queryByTestId('tax-way-recalculate')).toBeNull();
    expect(screen.queryByTestId('tax-way-enter')).toBeNull();
    expect(screen.queryByTestId('tax-way-exempt')).toBeNull();
  });

  it('reads an amount as money 0 or more', () => {
    expect(taxAmount('12.5')).toBe('12.50');
    expect(taxAmount('0')).toBe('0.00');
    expect(taxAmount('-1')).toBeNull();
    expect(taxAmount('1.234')).toBeNull();
  });
});

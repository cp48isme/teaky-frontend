import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LinePriceControl, { priceAmount } from '../LinePriceControl';
import { invoiceMonthWords, priceChangeBlocked } from '../../../lib/priceChange';
import type { LineItem, LinePriceOverrideResult } from '../../../types/order';

/** Price override on a placed order (backend, 16 Dec 2026): the staff line
 * offers Change price to printer_admin and the desk; Preview, then Save. */

const overrideLinePrice = vi.fn();
vi.mock('../../../api/orders', () => ({
  overrideLinePrice: (...args: unknown[]) => overrideLinePrice(...args),
}));

afterEach(() => overrideLinePrice.mockReset());

const line = (over: Partial<LineItem> = {}): LineItem =>
  ({ id: 'l1', order_id: 'o1', unit_price: 420, line_total: 420, unpriced: false, ...over }) as unknown as LineItem;

const RESULT: LinePriceOverrideResult = {
  order_id: 'o1',
  order_number: 'ORD-1',
  line_item_id: 'l1',
  line_no: 1,
  saved: false,
  unit_price: { before: 420, after: 400 },
  line_total: { before: 420, after: 400 },
  subtotal: { before: 420, after: 400 },
  total: { before: 434.99, after: 414.99 },
  tax_amount: 5,
  tax_recalculated: false,
  tax_note: 'Tax was not recalculated.',
  payment_to_settle: true,
  settle_sentence:
    "Payment to settle: line 1's price was changed after payment, so the total moved from $434.99 to $414.99 (-$20.00). Settle it by hand. Tax was not recalculated.",
  sentence: "Line 1: $420.00 → $400.00 a pack; the order's total $434.99 → $414.99. Tax was not recalculated. Nothing is saved until you confirm.",
};

async function fill(amount: string, reason: string) {
  await userEvent.click(screen.getByTestId('line-price-open'));
  await userEvent.type(screen.getByTestId('line-price-amount'), amount);
  await userEvent.type(screen.getByTestId('line-price-reason'), reason);
}

describe('Change price on a staff line', () => {
  it('previews (writes nothing), then saves with confirm, and says what changed', async () => {
    overrideLinePrice
      .mockResolvedValueOnce(RESULT)
      .mockResolvedValueOnce({ ...RESULT, saved: true, sentence: "Line 1: $420.00 → $400.00 a pack; the order's total $434.99 → $414.99. Tax was not recalculated." });
    const changed = vi.fn();
    render(<LinePriceControl orderId="o1" item={line()} roles={['order_desk']} onChanged={changed} />);
    await fill('400', 'agreed discount');
    await userEvent.click(screen.getByTestId('line-price-preview'));

    expect(await screen.findByTestId('line-price-preview-result')).toHaveTextContent('Total: $434.99 → $414.99');
    expect(screen.getByTestId('line-price-tax')).toHaveTextContent('Tax: $5.00, unchanged (Tax was not recalculated.)');
    expect(screen.getByTestId('line-price-settle')).toHaveTextContent(RESULT.settle_sentence!);
    expect(overrideLinePrice.mock.calls[0]).toEqual(['o1', 'l1', { unit_price: '400.00', reason: 'agreed discount', confirm: false }]);
    expect(changed).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId('line-price-save'));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(overrideLinePrice.mock.calls[1]).toEqual(['o1', 'l1', { unit_price: '400.00', reason: 'agreed discount', confirm: true }]);
    expect(screen.getByTestId('line-price-result')).toHaveTextContent("Saved. Line 1: $420.00 → $400.00 a pack; the order's total $434.99 → $414.99. Tax was not recalculated.");
  });

  it('shows the server refusal word for word and saves nothing', async () => {
    const refusal = 'This price is already in DocketManager. Change it there.';
    overrideLinePrice.mockRejectedValue(new Error(refusal));
    const changed = vi.fn();
    render(<LinePriceControl orderId="o1" item={line()} roles={['printer_admin']} onChanged={changed} />);
    await fill('400', 'agreed discount');
    await userEvent.click(screen.getByTestId('line-price-preview'));
    expect(await screen.findByTestId('line-price-result')).toHaveTextContent(`Not saved: ${refusal}`);
    expect(screen.queryByTestId('line-price-save')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it('needs a price in dollars and a reason before Preview', async () => {
    render(<LinePriceControl orderId="o1" item={line()} roles={['printer_admin']} onChanged={vi.fn()} />);
    await fill('4.005', 'ok');
    expect(screen.getByTestId('line-price-preview')).toBeDisabled();
    expect(screen.getByText('Enter the price in dollars, 0 or more (e.g. 12.50).')).toBeInTheDocument();
    expect(screen.getByText('Say why (3 characters or more).')).toBeInTheDocument();
  });

  it('is not offered to roles without pricing:answer, on a cancelled order, or on an unpriced line', () => {
    const { rerender } = render(<LinePriceControl orderId="o1" item={line()} roles={['portal_admin']} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-price-open')).toBeNull();
    rerender(<LinePriceControl orderId="o1" item={line()} roles={['floor_worker']} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-price-open')).toBeNull();
    rerender(<LinePriceControl orderId="o1" item={line()} roles={['printer_admin']} cancelled onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-price-open')).toBeNull();
    rerender(<LinePriceControl orderId="o1" item={line({ unpriced: true, unit_price: null, line_total: null } as Partial<LineItem>)} roles={['printer_admin']} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-price-open')).toBeNull();
    rerender(<LinePriceControl orderId="o1" item={line()} roles={['order_desk']} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-price-open')).toHaveTextContent('Change price');
  });

  it('reads typed money', () => {
    expect(priceAmount('12.5')).toBe('12.50');
    expect(priceAmount('0')).toBe('0.00');
    expect(priceAmount('-1')).toBeNull();
    expect(priceAmount('1.234')).toBeNull();
  });

  it('on a shipped or invoiced order shows Change price disabled with the reason (Clayton 10:08, Q3)', () => {
    const shipped = priceChangeBlocked({ order_number: 'ORD-1', status: 'shipped', shipped_at: '2026-12-15T10:00:00Z' }, null);
    expect(shipped).toBe("Order ORD-1 has shipped, so its prices can't be changed.");
    const invoiced = priceChangeBlocked({ order_number: 'ORD-1', status: 'approved', shipped_at: null }, '2026-12-01');
    expect(invoiced).toBe("Order ORD-1 has its invoice month set (December 2026), so its prices can't be changed.");
    expect(priceChangeBlocked({ order_number: 'ORD-1', status: 'approved', shipped_at: null }, null)).toBeNull();
    expect(invoiceMonthWords('2027-01-01')).toBe('January 2027');

    const { rerender } = render(<LinePriceControl orderId="o1" item={line()} roles={['order_desk']} blocked={shipped} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-price-open')).toBeDisabled();
    expect(screen.getByTestId('line-price-blocked')).toHaveTextContent(shipped!);
    rerender(<LinePriceControl orderId="o1" item={line()} roles={['printer_admin']} blocked={invoiced} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-price-open')).toBeDisabled();
    expect(screen.getByTestId('line-price-blocked')).toHaveTextContent(invoiced!);
    expect(overrideLinePrice).not.toHaveBeenCalled();
  });

  it('is not offered when the shop turned Allow price override off', () => {
    render(<LinePriceControl orderId="o1" item={line()} roles={['printer_admin']} enabled={false} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-price-open')).toBeNull();
  });
});

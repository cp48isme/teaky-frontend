import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import OrderFollowUpsPanel, { doneLine } from '../OrderFollowUpsPanel';
import { holdFix, holdReasonWords } from '../../../lib/holds';

/** Backend W6 and F7 (Clayton, 7 Dec 2026 15:40): a cancelled paid order shows
 * "payment to settle" and the DocketManager reminder as staff tasks, closed by
 * a person with a reason; a tax that could not be calculated reads in words. */

const markFollowUpDone = vi.fn(() => Promise.resolve([]));
vi.mock('../../../api/orders', () => ({
  markFollowUpDone: (...args: unknown[]) => markFollowUpDone(...(args as [])),
}));

const settle = {
  key: 'settle_payment',
  text: 'Payment to settle: this order was paid ($30.00) and is cancelled. Nothing was refunded; settle it by hand.',
  done: false,
};
const docket = {
  key: 'cancel_in_docketmanager',
  text: 'Cancel it in DocketManager by hand (#87401).',
  done: false,
};

describe('OrderFollowUpsPanel', () => {
  it('shows nothing when the order has no tasks, or a backend that sends none', () => {
    const { container } = render(<OrderFollowUpsPanel order={{ id: 'o-1', follow_ups: [] }} onChanged={() => {}} canClose />);
    expect(container).toBeEmptyDOMElement();
    const older = render(<OrderFollowUpsPanel order={{ id: 'o-1' }} onChanged={() => {}} canClose />);
    expect(older.container).toBeEmptyDOMElement();
  });

  it('shows payment to settle and the DocketManager reminder in words', () => {
    render(<OrderFollowUpsPanel order={{ id: 'o-1', follow_ups: [settle, docket] }} onChanged={() => {}} canClose />);
    expect(screen.getByTestId('follow-up-settle_payment')).toHaveTextContent(
      'Payment to settle. Payment to settle: this order was paid ($30.00) and is cancelled. Nothing was refunded; settle it by hand.',
    );
    expect(screen.getByTestId('follow-up-cancel_in_docketmanager')).toHaveTextContent(
      'Cancel in DocketManager. Cancel it in DocketManager by hand (#87401).',
    );
  });

  it('closes a task only with a reason of 3 characters or more, then reloads', async () => {
    const onChanged = vi.fn();
    const user = userEvent.setup();
    render(<OrderFollowUpsPanel order={{ id: 'o-1', follow_ups: [settle] }} onChanged={onChanged} canClose />);
    await user.click(screen.getByTestId('follow-up-open-settle_payment'));
    const close = screen.getByTestId('follow-up-close-settle_payment');
    expect(close).toBeDisabled();
    expect(screen.getByText('Say what was done (3 characters or more).')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Why it is done'), '  refunded by hand in Stripe ');
    expect(close).toBeEnabled();
    await user.click(close);
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(markFollowUpDone).toHaveBeenCalledWith('o-1', 'settle_payment', 'refunded by hand in Stripe');
  });

  it('a done task shows when and why, and no button', () => {
    render(
      <OrderFollowUpsPanel
        order={{
          id: 'o-1',
          follow_ups: [{ ...settle, done: true, done_at: '2026-12-07T21:00:00Z', done_reason: 'refunded by hand in Stripe' }],
        }}
        onChanged={() => {}}
        canClose
      />,
    );
    expect(screen.getByTestId('follow-up-done-settle_payment')).toHaveTextContent('refunded by hand in Stripe');
    expect(screen.queryByTestId('follow-up-open-settle_payment')).toBeNull();
    expect(doneLine({ done_at: null, done_reason: 'settled' })).toBe('Done: settled');
  });

  it('a tax that could not be calculated reads in words, with what to do', () => {
    expect(holdReasonWords('tax_not_calculated')).toBe('Tax could not be calculated');
    expect(holdFix({ reason: 'tax_not_calculated', order_id: 'o-1' })).toEqual({
      text: 'Settle the tax on the order: recalculate, enter it, or mark it tax-exempt.',
      href: '/production/orders/o-1#order-tax',
    });
  });
});

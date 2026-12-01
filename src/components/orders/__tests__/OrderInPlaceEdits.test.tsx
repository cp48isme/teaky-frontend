import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderContactsPanel from '../OrderContactsPanel';
import OrderShippingPanel from '../OrderShippingPanel';
import OrderLinesPanel from '../OrderLinesPanel';
import { trailText } from '../OrderTrailPanel';
import type { Order } from '../../../types/order';

/** C3 in-place edits (1 Dec 2026): the contact, who it is for, the ship-to,
 * a line's lane and a line's art, each edited where it is shown with a
 * reason; the result in words beside the button; the refreshed order handed
 * back so the trail re-reads; a refusal in the server's words; nothing for a
 * reader. */

const updateOrder = vi.fn();
const changeLineLane = vi.fn();
const setLineArt = vi.fn();
const listOrderFiles = vi.fn();
vi.mock('../../../api/orders', () => ({ updateOrder: (...a: unknown[]) => updateOrder(...a) }));
vi.mock('../../../api/orderEdits', () => ({
  changeLineLane: (...a: unknown[]) => changeLineLane(...a),
  setLineArt: (...a: unknown[]) => setLineArt(...a),
}));
vi.mock('../../../api/orderFiles', () => ({ listOrderFiles: (...a: unknown[]) => listOrderFiles(...a) }));

const order = {
  id: 'o1',
  organization_id: 'org',
  order_number: 'ORD-1',
  status: 'confirmed',
  payment_status: 'paid',
  shipping_address: { name: 'Front desk', line1: '1 Main St', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' },
  ordering_contact: null,
  for_whom: { name: 'Housekeeping' },
  tags: [],
  line_items: [
    { id: 'l1', order_id: 'o1', product_id: 'p', product_name: 'Key card sleeve', product_sku: 'KCS', quantity: 1, size: null, color: null, unit_price: 1, line_total: 1, needs_proof: false, proof_status: null, lane: 'press_run', artwork_disposition: 'no_artwork' },
  ],
  subtotal: 1,
  tax: 0,
  shipping_cost: 0,
  total: 1,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
} as unknown as Order;

beforeEach(() => {
  updateOrder.mockReset();
  changeLineLane.mockReset();
  setLineArt.mockReset();
  listOrderFiles.mockReset();
});

describe('the ordering contact and who it is for', () => {
  it('opens its fields, sends the contact with the reason, says what happened and hands the order back', async () => {
    const onOrderChanged = vi.fn();
    const updated = { ...order, ordering_contact: { name: 'Dana Reyes', email: 'dana@example.com' } };
    updateOrder.mockResolvedValue(updated);
    render(<OrderContactsPanel order={order} onOrderChanged={onOrderChanged} readOnly={false} />);
    expect(screen.getByTestId('contact-ordering_contact-value')).toHaveTextContent('Not named');
    expect(screen.getByTestId('contact-for_whom-value')).toHaveTextContent('Housekeeping');
    await userEvent.click(screen.getByTestId('contact-ordering_contact-open'));
    await userEvent.type(screen.getByTestId('contact-ordering_contact-name'), 'Dana Reyes');
    await userEvent.type(screen.getByTestId('contact-ordering_contact-email'), 'dana@example.com');
    await userEvent.type(screen.getByTestId('contact-ordering_contact-why'), 'the hotel named a new buyer');
    await userEvent.click(screen.getByTestId('contact-ordering_contact-save'));
    await waitFor(() => expect(onOrderChanged).toHaveBeenCalledWith(updated));
    expect(updateOrder).toHaveBeenCalledWith('o1', {
      ordering_contact: { name: 'Dana Reyes', title: null, email: 'dana@example.com', phone: null },
      why: 'the hotel named a new buyer',
    });
    expect(screen.getByTestId('contact-ordering_contact-result')).toHaveTextContent('Ordering contact changed');
    expect(screen.getByTestId('contact-ordering_contact-result')).toHaveTextContent('by you — the reason is on the trail');
    expect(screen.queryByTestId('contact-ordering_contact-form')).toBeNull();
  });

  it('refuses to save without a reason and sends nothing', async () => {
    render(<OrderContactsPanel order={order} onOrderChanged={vi.fn()} readOnly={false} />);
    await userEvent.click(screen.getByTestId('contact-for_whom-open'));
    await userEvent.click(screen.getByTestId('contact-for_whom-save'));
    expect(screen.getByTestId('contact-for_whom-result')).toHaveTextContent('Say why');
    expect(updateOrder).not.toHaveBeenCalled();
  });

  it('offers nothing to a reader', () => {
    render(<OrderContactsPanel order={order} onOrderChanged={vi.fn()} readOnly />);
    expect(screen.queryByTestId('contact-ordering_contact-open')).toBeNull();
    expect(screen.queryByTestId('contact-for_whom-open')).toBeNull();
  });
});

describe('the ship-to', () => {
  it('sends the whole address with the reason and shows the refusal in the server words', async () => {
    const onOrderChanged = vi.fn();
    updateOrder.mockRejectedValueOnce(new Error('shipping_address.line1: no PO Box — every shipment is UPS'));
    render(<OrderShippingPanel order={order} trackingInfo={null} onOrderChanged={onOrderChanged} readOnly={false} />);
    await userEvent.click(screen.getByTestId('ship-to-open'));
    const line1 = screen.getByTestId('ship-to-line1');
    await userEvent.clear(line1);
    await userEvent.type(line1, 'PO Box 9');
    await userEvent.type(screen.getByTestId('ship-to-why'), 'moved');
    await userEvent.click(screen.getByTestId('ship-to-save'));
    await waitFor(() => expect(screen.getByTestId('ship-to-result')).toHaveTextContent('no PO Box'));
    expect(screen.getByTestId('ship-to-result')).toHaveAttribute('data-result', 'refused');
    expect(screen.getByTestId('ship-to-form')).toBeInTheDocument();
    expect(onOrderChanged).not.toHaveBeenCalled();
    expect(updateOrder).toHaveBeenCalledWith('o1', { shipping_address: { ...order.shipping_address, line1: 'PO Box 9' }, why: 'moved' });
  });
});

describe("a line's lane and art", () => {
  it('shows the lane in words, sends the chosen lane with the reason, and shows a refusal in the server words', async () => {
    const onOrderChanged = vi.fn();
    changeLineLane.mockRejectedValueOnce(new Error('this line is in a press-run batch; the floor moves it (Held → Split once, or a proposal), not an edit here'));
    render(<OrderLinesPanel order={order} onOrderChanged={onOrderChanged} readOnly={false} />);
    expect(screen.getByTestId('line-lane-l1')).toHaveTextContent('Lane: press run');
    expect(document.body.textContent).not.toMatch(/press_run|stocked_goods/);
    await userEvent.click(screen.getByTestId('lane-l1-open'));
    await userEvent.selectOptions(screen.getByTestId('lane-l1-select'), 'stocked_goods');
    await userEvent.type(screen.getByTestId('lane-l1-why'), 'shelf item');
    await userEvent.click(screen.getByTestId('lane-l1-save'));
    await waitFor(() => expect(screen.getByTestId('lane-l1-result')).toHaveTextContent('press-run batch'));
    expect(changeLineLane).toHaveBeenCalledWith('o1', 'l1', { lane: 'stocked_goods', why: 'shelf item' });
    expect(onOrderChanged).not.toHaveBeenCalled();
  });

  it('a lane change that goes through hands the refreshed order back and the line reads the new lane', async () => {
    const onOrderChanged = vi.fn();
    const updated = { ...order, line_items: [{ ...order.line_items[0], lane: 'stocked_goods' }] } as Order;
    changeLineLane.mockResolvedValue(updated);
    const { rerender } = render(<OrderLinesPanel order={order} onOrderChanged={onOrderChanged} readOnly={false} />);
    await userEvent.click(screen.getByTestId('lane-l1-open'));
    await userEvent.selectOptions(screen.getByTestId('lane-l1-select'), 'stocked_goods');
    await userEvent.type(screen.getByTestId('lane-l1-why'), 'shelf item');
    await userEvent.click(screen.getByTestId('lane-l1-save'));
    await waitFor(() => expect(onOrderChanged).toHaveBeenCalledWith(updated));
    rerender(<OrderLinesPanel order={updated} onOrderChanged={onOrderChanged} readOnly={false} />);
    expect(screen.getByTestId('line-lane-l1')).toHaveTextContent('Lane: stocked goods');
  });

  it("reads the order's files when the art edit opens, sends the chosen file with the reason", async () => {
    const onOrderChanged = vi.fn();
    listOrderFiles.mockResolvedValue([
      { id: 'f1', order_id: 'o1', filename: 'proof-v2.pdf', file_url: '/uploads/proof-v2.pdf', file_size_bytes: 10, mime_type: 'application/pdf', file_category: 'document', uploaded_by_id: 'u', created_at: '2026-12-01T09:00:00Z' },
    ]);
    const updated = { ...order, line_items: [{ ...order.line_items[0], artwork_upload_url: '/uploads/proof-v2.pdf', art_source: 'shop_held' }] } as Order;
    setLineArt.mockResolvedValue(updated);
    render(<OrderLinesPanel order={order} onOrderChanged={onOrderChanged} readOnly={false} />);
    await userEvent.click(screen.getByTestId('art-l1-open'));
    const select = await screen.findByTestId('art-l1-select');
    expect(within(select).getByText('proof-v2.pdf')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('art-l1-why'), 'the approved proof');
    await userEvent.click(screen.getByTestId('art-l1-save'));
    await waitFor(() => expect(onOrderChanged).toHaveBeenCalledWith(updated));
    expect(setLineArt).toHaveBeenCalledWith('o1', 'l1', { file_id: 'f1', why: 'the approved proof' });
    expect(screen.getByTestId('art-l1-result')).toHaveTextContent('Art file changed');
  });

  it('says when there is no file to choose, and offers nothing to a reader', async () => {
    listOrderFiles.mockResolvedValue([]);
    const { unmount } = render(<OrderLinesPanel order={order} onOrderChanged={vi.fn()} readOnly={false} />);
    fireEvent.click(screen.getByTestId('art-l1-open'));
    expect(await screen.findByTestId('art-l1-none')).toHaveTextContent('upload one in Files below first');
    unmount();
    render(<OrderLinesPanel order={order} onOrderChanged={vi.fn()} readOnly />);
    expect(screen.queryByTestId('lane-l1-open')).toBeNull();
    expect(screen.queryByTestId('art-l1-open')).toBeNull();
  });
});

describe('the trail reads each edit in words', () => {
  const row = (action: string, details: Record<string, unknown>) =>
    ({ id: 'a', timestamp: '2026-12-01T09:00:00Z', action, author_name: 'Dana', details }) as never;
  it('names the fact, before and after, and the reason; lanes in words, never codes', () => {
    expect(trailText(row('order_contact_changed', { field: 'ordering_contact', before: null, after: { name: 'Dana Reyes', email: 'dana@example.com' }, why: 'new buyer' })))
      .toBe('ordering contact changed: nobody → Dana Reyes, dana@example.com — new buyer');
    expect(trailText(row('order_ship_to_changed', { before: { line1: '1 Main St', city: 'Austin', state: 'TX' }, after: { line1: '500 Congress Ave', city: 'Austin', state: 'TX' }, why: 'moved' })))
      .toBe('Ship-to changed: 1 Main St, Austin, TX → 500 Congress Ave, Austin, TX — moved');
    expect(trailText(row('line_lane_changed', { before: 'press_run', after: 'stocked_goods', why: 'shelf item' }))).toBe('Lane changed: press run → stocked goods — shelf item');
    expect(trailText(row('line_art_changed', { filename: 'proof-v2.pdf', why: 'approved' }))).toBe("Art set from the order's files: proof-v2.pdf — approved");
    expect(trailText(row('order_file_uploaded', { filename: 'a.pdf' }))).toBe('File uploaded: a.pdf');
    expect(trailText(row('order_file_deleted', { filename: 'a.pdf' }))).toBe('File deleted: a.pdf');
  });
});

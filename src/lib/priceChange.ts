import type { Order } from '../types/order';

/** Price override on a placed order (Clayton 10:08, 16 Dec 2026, Q3): on a
 * shipped or invoiced order the staff line shows "Change price" disabled with
 * the reason; the server's refusal stays the backstop. The words are the
 * server's sentences without their "Nothing was saved." */

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "December 2026" for an invoice month as the server stores it ("2026-12-01"). */
export function invoiceMonthWords(month: string): string {
  const [year, number] = month.split('-');
  const name = MONTHS[Number(number) - 1];
  return name && year ? `${name} ${year}` : month;
}

const SHIPPED_STATUSES = new Set(['shipped', 'delivered', 'completed']);

/** Why the order's prices can't be changed, or null when they can (as far
 * as the page knows: the server decides the rest, such as a batch already in
 * DocketManager). */
export function priceChangeBlocked(
  order: Pick<Order, 'order_number' | 'status' | 'shipped_at'>,
  invoiceMonth: string | null | undefined,
): string | null {
  if (order.shipped_at || SHIPPED_STATUSES.has(order.status)) {
    return `Order ${order.order_number} has shipped, so its prices can't be changed.`;
  }
  if (invoiceMonth) {
    return `Order ${order.order_number} has its invoice month set (${invoiceMonthWords(invoiceMonth)}), so its prices can't be changed.`;
  }
  return null;
}

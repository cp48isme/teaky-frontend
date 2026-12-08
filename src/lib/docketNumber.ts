import { currentRoles, hasProductionRules } from './roles';
import type { Order } from '../types/order';
import type { BatchSummary } from '../types/production';

/** #406 (Fable, 8 Dec 2026): Withdraw is offered only where a person recorded
 * the number (the live recording says so); DocketManager's own number is
 * never withdrawn, so the control never shows for it. */
export function offersWithdrawOnOrder(
  order: Pick<Order, 'dm_order_id' | 'docket_number_recorded_by_person'>,
): boolean {
  return !!order.dm_order_id && order.docket_number_recorded_by_person === true;
}

export function offersWithdrawOnBatch(
  batch: Pick<BatchSummary, 'docket_number' | 'docket_number_recorded_by_person' | 'cancelled'>,
): boolean {
  return !batch.cancelled && !!batch.docket_number && batch.docket_number_recorded_by_person === true;
}

/** The order page's Withdraw (Fable, 8 Dec 2026): only for production:rules,
 * the role the server's withdraw route requires, beside the recorded-by-a-
 * person rule; so a Desk sign-in never sees it. */
export function withdrawShownOnOrder(
  order: Pick<Order, 'dm_order_id' | 'docket_number_recorded_by_person'>,
  roles: string[] = currentRoles(),
): boolean {
  return hasProductionRules(roles) && offersWithdrawOnOrder(order);
}

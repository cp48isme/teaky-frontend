import { REASONS } from './held';
import type { CustomJobLine, RouteEditStep, RouteStepRead } from '../types/customJob';
import type { QueueHold } from '../types/releaseUnit';

/** The custom-job list and the lane defaults in words (DRAFT, 3 Dec 2026). Pure. */

/** "Banner · 2", or with a pack: "Menu · 4 × 25 (100 pieces)". */
export function lineWords(line: CustomJobLine): string {
  return line.pack_size > 1 ? `${line.product} · ${line.quantity} × ${line.pack_size} (${line.pieces} pieces)` : `${line.product} · ${line.quantity}`;
}

/** A hold on the job in words: its title, and the server's sentence when it has one. */
export function holdWords(hold: QueueHold): string {
  const title = REASONS[hold.reason]?.title ?? 'Held';
  return hold.detail ? `${title}: ${hold.detail}` : title;
}

/** A change's reason is required: at least this many characters. */
export const MIN_REASON = 3;

export function reasonOk(reason: string): boolean {
  return reason.trim().length >= MIN_REASON;
}

/** The reason an Accept of a DocketManager suggestion carries: a person accepted it. */
export const ACCEPT_REASON = 'Accepted the DocketManager suggestion';

/** The route as it stands, as the edit's steps, with one vendor step added at the end. Pure. */
export function withVendorStep(route: RouteStepRead[], step: { name: string; vendorName: string; days: number }): RouteEditStep[] {
  return [
    ...route.map((s): RouteEditStep => (s.owner_kind === 'vendor' ? { name: s.name, owner_kind: 'vendor', vendor_name: s.vendor_name } : { name: s.name, owner_kind: 'station' })),
    { name: step.name, owner_kind: 'vendor', vendor_name: step.vendorName, lead_time_days: step.days },
  ];
}

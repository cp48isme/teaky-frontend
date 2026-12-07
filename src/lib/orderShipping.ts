import type { Order } from "../types/order";
import { isChannelOrder } from "./orderStatusRules";

/** Shipping by hand (Clayton, 7 Dec 2026, 15:40 and 15:55), mirroring the
 * server's `order_shipping_rules.py`:
 *
 * - A channel order's (Taylor, PageDNA, Inspire) status follows its batches:
 *   no status buttons and no production-status buttons. Its one hand act is
 *   Mark shipped.
 * - "Shipped" needs the order's tracking number, or a reason of three
 *   characters or more; Mark shipped is the one place it is set, for every
 *   order, so the reason is always asked where it is needed.
 * - Teaky never writes to Taylor: the tracking number is shown to copy. */

const CHANNEL_SHIPPABLE = new Set(["submitted", "approved", "in_production", "quality_check"]);
const HAND_SHIPPABLE = new Set(["in_production", "quality_check"]);
const SHIPPED = new Set(["shipped", "delivered", "completed"]);
export const MIN_REASON = 3;

/** One channel set (fe #196's `isChannelOrder`, mirroring the server's
 * HAND_STATUS_CHANNELS). */
export function statusFollowsUnits(order: Pick<Order, "channel">): boolean {
  return isChannelOrder(order);
}

const CHANNEL_NAMES: Record<string, string> = {
  taylor: "Taylor",
  pagedna: "PageDNA",
  inspire: "Inspire",
};

/** The sentence a channel order shows in place of its status buttons. */
export function followsUnitsSentence(order: Pick<Order, "channel">): string | null {
  if (!statusFollowsUnits(order)) return null;
  const name = CHANNEL_NAMES[order.channel ?? ""] ?? "A channel";
  return `A ${name} order's status follows its batches. When it has gone out, use Mark shipped.`;
}

/** The status buttons a person may press: none on a channel order, and never
 * "shipped" (Mark shipped carries the tracking number or the reason). */
export function statusButtons(order: Pick<Order, "channel">, next: string[]): string[] {
  if (statusFollowsUnits(order)) return [];
  return next.filter((s) => s !== "shipped");
}

/** True where the server takes Mark shipped from the order's status. */
export function markShippedOffered(order: Pick<Order, "channel" | "status">): boolean {
  if (order.status === "cancelled" || SHIPPED.has(order.status)) return false;
  return (statusFollowsUnits(order) ? CHANNEL_SHIPPABLE : HAND_SHIPPABLE).has(order.status);
}

/** Shipped (or past it) with no tracking number: the order shows it. */
export function shippedWithoutTracking(
  order: Pick<Order, "status" | "tracking_number">,
): boolean {
  return SHIPPED.has(order.status) && !(order.tracking_number ?? "").trim();
}

/** Why Mark shipped can't be pressed yet, or null when it can. */
export function markShippedBlocked(
  order: Pick<Order, "tracking_number">,
  typedTracking: string,
  reason: string,
): string | null {
  if (typedTracking.trim() || (order.tracking_number ?? "").trim()) return null;
  if (reason.trim().length >= MIN_REASON) return null;
  return "Type the tracking number, or give a reason of 3 characters or more to mark it shipped without one.";
}

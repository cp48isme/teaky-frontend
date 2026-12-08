/** Held facts (dispatch 7 Dec 2026, item 5): the reasons a fact answers, the
 * shapes the routes take, and the ship-to check the form uses. */

export const FACT_REASONS = ['ship_to_incomplete', 'ship_to_unparsed', 'art_ambiguous', 'art_missing', 'art_preflight'] as const;
export type FactReason = (typeof FACT_REASONS)[number];

export function isFactReason(reason: string): reason is FactReason {
  return (FACT_REASONS as readonly string[]).includes(reason);
}

export interface ShipTo {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export interface ZipListing {
  line_item_id: string;
  kept: boolean;
  files: { name: string; size_bytes: number }[];
  detail: string;
}

export const ART_ACCEPT = 'application/pdf,image/png,image/jpeg';

export function shipToIsComplete(address: ShipTo): boolean {
  return Boolean(address.name.trim() && address.line1.trim() && address.city.trim() && /^[A-Za-z]{2}$/.test(address.state.trim()) && /^\d{5}(-\d{4})?$/.test(address.postal_code.trim()));
}

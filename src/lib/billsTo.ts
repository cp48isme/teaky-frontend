import type { components } from '../types/generated/api';

/** "Bills to" for one row (walk 5, 9 Dec 2026, Fable; ruling 4 Nov): the
 * entity's own stored name, as the server carries it, never its code. An
 * older backend sends only the code, shown as it was until it does. */
export function billsToName(row: {
  business_entity?: string | null;
  business_entity_ref?: components['schemas']['BusinessEntityRef'] | null;
}): string {
  return row.business_entity_ref ? row.business_entity_ref.name : (row.business_entity ?? '');
}

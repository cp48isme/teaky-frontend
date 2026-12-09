import type { BatchListFilter, BatchSummary } from '../types/production';

/** Fable's note (batch-state-one-answer, 7 Dec 2026): the server answers
 * each batch's one state, its words and the list filters that show it. This
 * file holds no state rule: it names the filters for the Show menu and reads
 * the server's answer. */

export const BATCH_FILTERS: readonly { value: BatchListFilter; label: string }[] = [
  { value: 'working', label: 'Working set' },
  { value: 'open', label: 'Open' },
  { value: 'held', label: 'Held' },
  { value: 'recorded_or_pushed', label: 'Recorded or pushed' },
  { value: 'on_the_floor', label: 'On the floor' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

/** The note: "The default view stays the working set". */
export const DEFAULT_BATCH_FILTER: BatchListFilter = 'working';

export function filterLabel(filter: BatchListFilter): string {
  return BATCH_FILTERS.find((f) => f.value === filter)?.label ?? filter;
}

/** Whether the server lists this batch under the filter. */
export function shownBy(b: Pick<BatchSummary, 'filters'>, filter: BatchListFilter): boolean {
  return (b.filters ?? []).includes(filter);
}

/** The sentence a person reads for the batch's state, as the server said it. */
export function stateWords(b: Pick<BatchSummary, 'state_words'>): string {
  return b.state_words ?? '';
}

/** "Bills to" (walk 5, 8 Dec 2026; ruling 4 Nov): each entity's own stored
 * name, as the server carries it. An older backend sends only the codes,
 * shown as they were until it does. */
export function billsToNames(b: Pick<BatchSummary, 'business_entities' | 'business_entity_refs'>): string[] {
  return b.business_entity_refs ? b.business_entity_refs.map((e) => e.name) : (b.business_entities ?? []);
}

/** Whether the batch still takes lines, so its empty positions and fill
 * advice mean something (walk 5, 8 Dec 2026, Fable): the server lists it
 * under "open" (held, empty or open) and Push alone did not make it — the
 * placer never draws into a Push-alone batch (backend #455). */
export function takesLines(b: Pick<BatchSummary, 'filters' | 'pushed_alone'>): boolean {
  return shownBy(b, 'open') && !b.pushed_alone;
}

/** The colour of the state's words: the danger colour when the server says
 * the batch needs a person's attention (Fable, 8 Dec 2026), else the page's
 * own. No state rule here. */
export function stateTone(b: Pick<BatchSummary, 'needs_attention'>): string | undefined {
  return b.needs_attention ? 'var(--sg-danger)' : undefined;
}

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

/** The colour of the state's words, from the server's state alone. */
export function stateTone(b: Pick<BatchSummary, 'batch_state'>): string | undefined {
  switch (b.batch_state) {
    case 'cancelled':
    case 'every_order_cancelled':
    case 'held':
      return 'var(--sg-danger)';
    case 'being_pushed_out':
    case 'recorded_not_sent':
      return 'var(--sg-warn)';
    default:
      return undefined;
  }
}

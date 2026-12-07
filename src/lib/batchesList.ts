import type { BatchSummary } from '../types/production';
import { batchLevelHolds, isHeld } from './holds';

/** The list view's pure helpers (a26, 18 Nov 2026): the row's words and the sort. */
export type SortKey = 'batch' | 'stock' | 'slots' | 'orders' | 'oldest' | 'state';


/** W7 (Clayton's walk, 5 Dec 2026): a batch is past push-out when its own
 * path says so — pushed out, in production, shipped or cancelled — or it has
 * a Docket number or a released state. Such a batch is never "Next to push"
 * and never offers Push out. */
const PAST_PUSH_STEPS = new Set(['pushed_out', 'in_production', 'shipped', 'cancelled']);

export function pastPushOut(b: Pick<BatchSummary, 'path' | 'docket_number' | 'release_state'>): boolean {
  return Boolean(b.docket_number) || b.release_state === 'released' || PAST_PUSH_STEPS.has(b.path?.step ?? '');
}

export function stateText(b: BatchSummary): string {
  if (b.cancelled) return 'cancelled';
  if (b.marked_done_at) return `marked done · ${new Date(b.marked_done_at).toLocaleDateString()}`;
  // Floor walk 4 Dec 2026 (F2): never "open" while a hold is open.
  if (batchLevelHolds(b).length) return 'held';
  if (isHeld(b)) return 'held: a line';
  if (b.docket_number) return `pushed out · Docket ${b.docket_number}`;
  if (b.release_state === 'released') return 'released';
  if (b.release_state === 'releasing') return 'releasing';
  return 'open';
}

export function slotsText(b: BatchSummary): string {
  const base = `${b.used} / ${b.capacity}`;
  if (b.full) return `${base} · full`;
  if (b.half) return `${base} · half`;
  if (b.blanks) return `${base} · ${b.blanks} empty position${b.blanks === 1 ? '' : 's'} if pushed out now`;
  return base;
}

export function sortBatches(rows: BatchSummary[], key: SortKey, direction: 'asc' | 'desc'): BatchSummary[] {
  const sign = direction === 'asc' ? 1 : -1;
  const value = (b: BatchSummary): number | string => {
    switch (key) {
      case 'batch':
        return b.batch_number ?? 0;
      case 'stock':
        return b.stock;
      case 'slots':
        return b.capacity ? b.used / b.capacity : 0;
      case 'orders':
        return b.orders;
      case 'oldest':
        return b.oldest_line_age_seconds ?? -1;
      default:
        return stateText(b);
    }
  };
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === vb) return 0;
    return (va < vb ? -1 : 1) * sign;
  });
}


/** Clayton's walk on Deploy 3 (7 Dec 2026), item 5: a search that finds
 * batches the page is not showing says which filter hides them. `matches` is
 * the search and the batch-number box; `inSection` the Show choice; `passesTags`
 * the tag chips. Null when nothing that matches is hidden, or nothing is typed. */
export interface HiddenByFilters {
  count: number;
  filters: string[];
  text: string;
}

export function hiddenByFilters(args: {
  all: BatchSummary[];
  searching: boolean;
  matches: (b: BatchSummary) => boolean;
  inSection: (b: BatchSummary) => boolean;
  passesTags: (b: BatchSummary) => boolean;
  show: string;
}): HiddenByFilters | null {
  if (!args.searching) return null;
  const hidden = args.all.filter((b) => args.matches(b) && !(args.inSection(b) && args.passesTags(b)));
  if (!hidden.length) return null;
  const filters: string[] = [];
  if (hidden.some((b) => !args.inSection(b))) filters.push(`the ${args.show} filter`);
  if (hidden.some((b) => !args.passesTags(b))) filters.push('the tag filter');
  const n = hidden.length;
  return {
    count: n,
    filters,
    text: `${n} batch${n === 1 ? '' : 'es'} match${n === 1 ? 'es' : ''} but ${n === 1 ? 'is' : 'are'} hidden by ${filters.join(' and ')}.`,
  };
}

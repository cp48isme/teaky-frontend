import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listBatches } from '../../api/production';
import { listHeldQueue } from '../../api/releaseUnits';
import { pastPushOut } from '../../lib/batchesList';
import type { BatchSummary } from '../../types/production';
import type { HeldQueueEntry } from '../../types/releaseUnit';

/** M4 (usability read #7, 5 Dec 2026): for a shop with a floor, the owner's
 * Dashboard opens on today — open batches, the full ones waiting to be pushed
 * out, what is held, what went out today — each a link to where it is worked.
 * A shop whose batches cannot be read (no floor) shows nothing here. */

export interface TodayCounts {
  open: number;
  readyToPush: number;
  held: number;
  pushedToday: number;
}

function sameLocalDay(iso: string | null | undefined, now: Date): boolean {
  if (!iso) return false;
  const at = new Date(iso);
  return at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
}

export function todayCounts(batches: BatchSummary[], held: HeldQueueEntry[], now: Date = new Date()): TodayCounts {
  const live = batches.filter((b) => !b.cancelled && !b.marked_done_at);
  // onlk (Deploy 4, 7 Dec 2026): "not pushed" is the Batches page's own rule
  // (pastPushOut), so a batch in production with no Docket number is never Open.
  const notPushed = live.filter((b) => !pastPushOut(b));
  return {
    open: notPushed.length,
    readyToPush: notPushed.filter((b) => b.full).length,
    held: held.length,
    pushedToday: batches.filter((b) => (b.docket_number || b.release_state === 'released') && sameLocalDay(b.released_at, now)).length,
  };
}

export default function TodayOnTheFloor() {
  const [counts, setCounts] = useState<TodayCounts | null>(null);
  useEffect(() => {
    Promise.resolve()
      .then(() => Promise.all([listBatches(), listHeldQueue()]))
      .then(([batches, held]) => setCounts(todayCounts(batches, held)))
      .catch(() => setCounts(null));
  }, []);
  if (!counts) return null;
  const tiles: { label: string; value: number; to: string; testId: string }[] = [
    { label: 'Open batches', value: counts.open, to: '/production/batches', testId: 'today-open' },
    { label: 'Full, waiting to push out', value: counts.readyToPush, to: '/production/batches', testId: 'today-ready' },
    { label: 'Held', value: counts.held, to: '/production/held', testId: 'today-held' },
    { label: 'Pushed out today', value: counts.pushedToday, to: '/production/batches', testId: 'today-pushed' },
  ];
  return (
    <section aria-labelledby="today-heading" data-testid="today-on-the-floor" className="rounded-lg border border-gray-200 bg-white p-5">
      <h2 id="today-heading" className="text-lg font-semibold text-brand-dark">
        Today on the floor
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.testId} to={t.to} data-testid={t.testId} className="rounded-md border border-gray-200 p-3 hover:border-gray-400">
            <div className="text-2xl font-bold tabular-nums">{t.value}</div>
            <div className="text-sm text-gray-600">{t.label}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import NotePlacedLines from '../../components/production/NotePlacedLines';
import { ApiError } from '../../api/client';
import { getStationView, holdFromStation, listStationScans, resolveBarcode, scanArrived, scanDone, undoScan } from '../../api/production';
import { clearUnitHold, releaseStationHold } from '../../api/releaseUnits';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import CameraScan from '../../components/production/CameraScan';
import { alreadyHeldSentence } from '../../components/production/DeskHold';
import { ageText } from '../../lib/production';
import { isScanCode } from '../../lib/scanCode';
import type { RouteStep, StationScan, StationView } from '../../types/production';
import { lineHoldSentence, reasonMeta } from '../../lib/held';
import { UNDO_SECONDS, heldSentence, wantsFlash } from '../../lib/floorFeedback';
import PageSentence from '../../components/PageSentence';
import { ASK_ADMIN_NEXT_STEP, RELEASE_NEXT_STEP, holdWhoWhenWhere } from '../../lib/holds';
import { isFloorOnly, isShadowReader } from '../../lib/roles';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';

/** Board 3: the station view — one station per device, chosen once and
 * remembered in this browser; a scan field that takes keyboard-wedge input
 * (the scanner types the unit id and Enter); Arrived / Done call day 3's
 * endpoints; a scan out of order shows the refusal as the server words it;
 * "hold this batch" with a note; the station's last scans.
 *
 * Rev 49 (30 Nov 2026, item 6): phones are the scanners. The camera button is
 * front and centre and hands its text to the same `lookUp` the typed path
 * uses; an eight-character ticket code is resolved to its unit first (the
 * ticket's Code 128 is the scan code, never the id); the last scan is shown
 * large enough to read at arm's length; targets are at least 48 px; station
 * and initials are re-read from this browser's storage whenever the page
 * comes back after a lock/unlock; the field's placeholder is two words and
 * the sentence is a help line beneath it, so nothing clips at phone width.
 *
 * Ruling A (1 Dec 2026, Clayton's phone walk of rev 48.3): one full-width
 * result state carries the outcome and the batch number — green "Batch 101
 * arrived at Prepress · 1:31 pm · CP" with a buzz where the phone has one, red
 * "Refused — <the server's reason>", neutral after a look-up. A batch with no
 * route says so in plain words ("…has no route yet, so nothing was recorded");
 * "The route is finished" only when there are steps and every one is done. One
 * intro sentence (the Guide's); the batch number once. */

const STATION_KEY = 'teaky.floor.station';
const PERSON_KEY = 'teaky.floor.person';
const STATIONS = ['Prepress', 'Press 1', 'Press 2', 'Cutter', 'Folder', 'Bench 1', 'Shipping'];

function remembered(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* a private window: the choice lasts the page */
  }
}

const dark: React.CSSProperties = { background: 'var(--sg-ink)', color: 'var(--sg-paper)', borderRadius: 10, padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 16 };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', monospace" };
// The resting button is paper with ink on it (it read paper-on-paper before: the
// "Look up" and the not-yet-expected Arrived/Done buttons showed no words at all);
// the one that is expected next is the vein colour with paper on it.
const btn: React.CSSProperties = { padding: '14px 18px', borderRadius: 8, border: '1px solid var(--sg-muted-2)', background: 'var(--sg-paper)', color: 'var(--sg-ink)', fontWeight: 600, minHeight: 56, minWidth: 200, font: 'inherit', fontSize: 17, cursor: 'pointer' };
const go: React.CSSProperties = { ...btn, background: colors.vein, borderColor: colors.vein, color: 'var(--sg-paper)' };
const quiet: React.CSSProperties = { ...btn, minWidth: 0, minHeight: 48, fontSize: 15, fontWeight: 500, padding: '10px 14px' };
const resultBox: React.CSSProperties = { width: '100%', boxSizing: 'border-box', borderRadius: 12, padding: '18px 18px', display: 'flex', flexDirection: 'column', gap: 6 };

/** What the last scan did, in words a person reads from across the bench:
 * one sentence, the batch number in it once. */
export interface LastScan {
  outcome: 'arrived' | 'done' | 'held' | 'refused' | 'found' | 'undone' | 'released' | 'offline';
  sentence: string;
}

const RESULT_COLOURS: Record<LastScan['outcome'], { background: string; color: string }> = {
  arrived: { background: 'var(--sg-chip-done)', color: 'var(--sg-chip-done-ink)' },
  done: { background: 'var(--sg-chip-done)', color: 'var(--sg-chip-done-ink)' },
  held: { background: 'var(--sg-chip-at)', color: 'var(--sg-chip-at-ink)' },
  refused: { background: 'var(--sg-danger)', color: 'var(--sg-paper)' },
  found: { background: 'var(--sg-muted-2)', color: 'var(--sg-paper)' },
  undone: { background: 'var(--sg-muted-2)', color: 'var(--sg-paper)' },
  released: { background: 'var(--sg-chip-done)', color: 'var(--sg-chip-done-ink)' },
  offline: { background: 'var(--sg-chip-at)', color: 'var(--sg-chip-at-ink)' },
};

const RESULT_LABELS: Record<LastScan['outcome'], string> = {
  arrived: 'Recorded',
  done: 'Recorded',
  held: 'Held',
  refused: 'Not recorded',
  found: 'Found',
  undone: 'Undone',
  released: 'Released',
  offline: 'Not known',
};

/** Where a batch's route stands: no steps at all, every step done, or a step
 * still to come. Only "finished" may ever say the route is finished. */
export type RouteStanding = 'none' | 'finished' | 'open';

export function routeStanding(view: Pick<StationView, 'steps'>): RouteStanding {
  if (view.steps.length === 0) return 'none';
  return view.steps.every((s) => s.state === 'done' || s.state === 'skipped') ? 'finished' : 'open';
}

export function noRouteSentence(batchNumber: number | string): string {
  return `Batch ${batchNumber} has no route yet, so nothing was recorded.`;
}

/** D4/W (5 Dec 2026): what a typed entry must be. */
export const NOT_A_TICKET = "That isn't a ticket code. Scan the ticket or type its 8-character code.";
const UNIT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A step's state in words (D4, #13): never the code. */
export const STEP_STATE_WORDS: Record<string, string> = { pending: 'not started', at: 'arrived, not done yet', out: 'out at a vendor', done: 'done', skipped: 'skipped' };

/** How the floor names this unit everywhere (D7): the server's label — "Batch N"
 * for a press-run batch, else its order's PO — the same when found and recorded. */
export function unitName(view: Pick<StationView, 'batch_number'> & { label?: string }, fallback: string | null = null): string {
  return view.label || fallback || `Batch ${view.batch_number}`;
}

/** W1 (Clayton's walk, 5 Dec 2026): a held batch's result leads with HELD,
 * then each reason and who acts; a floor hold says Release it below. */
export function heldResult(name: string, holds: { reason: string; why: string }[]): string {
  const parts = holds.map((h) => {
    const floor = h.reason === 'person_hold';
    const who = floor ? 'Release it below with a note.' : reasonMeta(h.reason).nextStep;
    return `${h.why || reasonMeta(h.reason).title} — ${who}`;
  });
  return `HELD · ${name} · ${parts.join(' ') || 'Release it below with a note.'}`;
}

/** W2: a found batch records nothing until the button is tapped. */
export function foundSentence(view: Pick<StationView, 'expected' | 'expected_scan' | 'steps' | 'batch_number'> & { marked_done_at?: string | null }, name: string): string {
  if (view.marked_done_at) return `${name} was marked done by hand; nothing more to scan.`;
  const standing = routeStanding(view);
  if (standing === 'none') return noRouteSentence(view.batch_number);
  if (standing === 'finished' || !view.expected) return `${name} · the route is finished, nothing is expected.`;
  const tap = view.expected_scan === 'arrived' ? `Arrived at ${view.expected.name}` : `Done with ${view.expected.name}`;
  return `${name} · Nothing recorded yet. Tap ${tap} to record it.`;
}

/** The scan's time on this device's clock, short: "1:31 pm". The server's
 * instant when it reads as one, otherwise now. */
export function clockTime(at?: string, now: () => Date = () => new Date()): string {
  const parsed = at ? new Date(at) : null;
  const when = parsed && !Number.isNaN(parsed.getTime()) ? parsed : now();
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(when).replace(/[\u202f\u00a0]/g, ' ').replace(/\b(AM|PM)\b/, (m) => m.toLowerCase());
}

/** "Refused — <the server's reason>"; a reason that already opens with
 * "Refused" (the floor's 409s do) is shown as the server words it, not twice. */
export function refusedSentence(reason: string): string {
  return /^refused\b/i.test(reason.trim()) ? reason.trim() : `Refused — ${reason.trim()}`;
}

/** M2 (usability read #5, 5 Dec 2026): a request that never got an answer is
 * not a refusal — the scan may have been recorded. */
export const NO_CONNECTION = 'No connection. Check Last scans before trying again.';

/** fetch itself failed (offline, a dropped request): a TypeError, never an
 * answer from the server (an ApiError). */
export function isNoConnection(e: unknown): boolean {
  return e instanceof TypeError && !(e instanceof ApiError);
}

/** The result for a failed floor action: no connection, or the refusal. */
export function failedResult(e: unknown, fallback: string): LastScan {
  if (isNoConnection(e)) return { outcome: 'offline', sentence: NO_CONNECTION };
  return { outcome: 'refused', sentence: refusedSentence(e instanceof Error ? e.message : fallback) };
}

/** A short buzz on a recorded scan, two short ones on a refusal, where the
 * phone has one; never throws. D7 (5 Dec 2026): it does not depend on Reduce
 * Motion, and the result box carries the full signal (colour and words). */
export function buzz(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator, pattern: number | number[] = 120) {
  try {
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(pattern);
  } catch {
    /* a browser that refuses: the green state says it all */
  }
}

function useNarrow(maxWidth = 480): boolean {
  const query = `(max-width: ${maxWidth}px)`;
  const [narrow, setNarrow] = useState<boolean>(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setNarrow(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);
  return narrow;
}

function stepPill(step: RouteStep): React.CSSProperties {
  const base: React.CSSProperties = { display: 'inline-block', padding: '4px 10px', borderRadius: 999, fontSize: 13, fontWeight: 500 };
  if (step.state === 'done') return { ...base, background: 'var(--sg-chip-done)', color: 'var(--sg-chip-done-ink)' };
  if (step.state === 'at') return { ...base, background: 'var(--sg-chip-at)', color: 'var(--sg-chip-at-ink)' };
  if (step.state === 'skipped') return { ...base, background: 'var(--sg-chip-skipped)', color: 'var(--sg-chip-skipped-ink)' };
  return { ...base, background: 'var(--sg-paper)', color: 'var(--sg-paper-muted)' };
}

/** S2 (role spec §2): what a Floor user reads for a hold the floor did not place. */
export const DESK_RELEASES = 'This hold was not placed on the floor; the order desk releases it.';
export const DESK_RELEASES_OTHERS = 'Release clears the floor’s own hold; the order desk releases the others.';

export default function FloorPage() {
  const floorOnly = isFloorOnly();
  const shopTimezone = useShopTimezone();
  const [station, setStation] = useState<string>(() => remembered(STATION_KEY));
  const [person, setPerson] = useState<string>(() => remembered(PERSON_KEY));
  const [choosing, setChoosing] = useState<boolean>(() => !remembered(STATION_KEY) || !remembered(PERSON_KEY));
  const [scan, setScan] = useState('');
  const [card, setCard] = useState<StationView | null>(null);
  const [scans, setScans] = useState<StationScan[]>([]);
  const [busy, setBusy] = useState(false);
  const [holdNote, setHoldNote] = useState('');
  const [holding, setHolding] = useState(false);
  const [last, setLast] = useState<LastScan | null>(null);
  // The Undo offer after this person's accepted scan here: which batch, until when.
  const [undoable, setUndoable] = useState<{ unitId: string; batchNumber: number | string; until: number; seconds: number } | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [releaseNote, setReleaseNote] = useState('');
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const narrow = useNarrow();

  // Lock/unlock, another tab, a cleared site: whenever the page comes back,
  // the remembered station and initials are read again, never guessed.
  useEffect(() => {
    const reread = () => {
      if (document.visibilityState === 'hidden') return;
      const st = remembered(STATION_KEY);
      const who = remembered(PERSON_KEY);
      if (st) setStation(st);
      if (who) setPerson(who);
      setChoosing(!st || !who);
    };
    document.addEventListener('visibilitychange', reread);
    window.addEventListener('focus', reread);
    window.addEventListener('pageshow', reread);
    return () => {
      document.removeEventListener('visibilitychange', reread);
      window.removeEventListener('focus', reread);
      window.removeEventListener('pageshow', reread);
    };
  }, []);

  // The Undo countdown: one tick a second while the offer stands, then gone.
  useEffect(() => {
    if (!undoable) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= undoable.until) setUndoable(null);
    }, 500);
    return () => window.clearInterval(timer);
  }, [undoable]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 350);
    return () => window.clearTimeout(timer);
  }, [flash]);

  function signal(kind: 'ok' | 'bad') {
    buzz(undefined, kind === 'ok' ? 120 : [80, 60, 80]);
    if (wantsFlash()) setFlash(kind);
  }

  const refreshScans = useCallback(async () => {
    try {
      setScans(await listStationScans(station));
    } catch {
      setScans([]);
    }
  }, [station]);

  useEffect(() => {
    if (!choosing) refreshScans().catch(() => undefined);
  }, [choosing, refreshScans]);

  useEffect(() => {
    if (!choosing) scanRef.current?.focus();
  }, [choosing, card]);

  async function lookUp(text: string) {
    const id = text.trim();
    if (!id) return;
    setBusy(true);
    try {
      // A ticket's barcode is the eight-character scan code: resolve it to its
      // unit first. Anything else is taken as the unit id, as before.
      let unitId = id;
      let label: string | null = null;
      if (isScanCode(id)) {
        const found = await resolveBarcode(id);
        unitId = found.unit_id;
        label = found.batch_label;
      }
      const view = await getStationView(unitId);
      setCard(view);
      // M6 (usability read, 5 Dec 2026): scanning the next ticket keeps the
      // last scan's Undo until its time runs out; the box names its batch.
      setScan('');
      const batch = unitName(view, label);
      if (view.held) {
        // W1 (#2): a held batch is red, never "Next: …".
        setLast({ outcome: 'refused', sentence: heldResult(batch, view.batch_holds ?? []) });
        signal('bad');
      } else {
        setLast({ outcome: 'found', sentence: foundSentence(view, batch) });
      }
    } catch (e: unknown) {
      setCard(null);
      // D4 (#12): typed text the server cannot read as a unit (a batch
      // number, say) is not a ticket; an unknown ticket code is named.
      const notATicket = e instanceof ApiError && (e.status === 422 || (e.status === 404 && !isScanCode(id) && !UNIT_ID.test(id)));
      const words = notATicket ? NOT_A_TICKET : e instanceof ApiError && e.status === 404 ? `No batch answers to "${id}" in this shop.` : e instanceof Error ? e.message : 'The scan was refused';
      setLast(isNoConnection(e) ? failedResult(e, words) : { outcome: 'refused', sentence: refusedSentence(words) });
      signal('bad');
    } finally {
      setBusy(false);
    }
  }

  async function press(kind: 'arrived' | 'done') {
    if (!card?.expected) return;
    setBusy(true);
    try {
      const result = kind === 'arrived' ? await scanArrived(card.unit_id, card.expected.position, person, station) : await scanDone(card.unit_id, card.expected.position, person, station);
      const stamp = `${clockTime(result.scanned_at)} · ${result.scanned_by || person}`;
      setLast({
        outcome: kind,
        sentence: kind === 'arrived' ? `${unitName(card)} arrived at ${result.step.name} · ${stamp}` : `${unitName(card)} done with ${result.step.name} · ${stamp}${result.next_expected ? ` · next ${result.next_expected.name}` : ' · the route is finished'}`,
      });
      signal('ok');
      // F9: the server's window when it says one; the shared constant otherwise.
      const seconds = result.undo_seconds ?? UNDO_SECONDS;
      setUndoable({ unitId: card.unit_id, batchNumber: result.batch_number, until: Date.now() + seconds * 1000, seconds });
      setClock(Date.now());
      setCard(await getStationView(card.unit_id));
      await refreshScans();
    } catch (e: unknown) {
      // The server's own words: which scan it expected, and where.
      setLast(failedResult(e, 'The scan was refused'));
      signal('bad');
      try {
        setCard(await getStationView(card.unit_id));
      } catch {
        /* keep the card as it was */
      }
      await refreshScans();
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!undoable) return;
    const unitId = undoable.unitId;
    setBusy(true);
    try {
      const result = await undoScan(unitId, person, station);
      setUndoable(null);
      // D4 (#13): the step's state in words. The undo names the unit as the floor does.
      setLast({ outcome: 'undone', sentence: `Undone — ${card && card.unit_id === unitId ? unitName(card) : `batch ${result.batch_number}`} is back to ${result.step.name}, ${STEP_STATE_WORDS[result.step.state] ?? 'as before'} · ${clockTime(result.undone_at)} · ${result.scanned_by || person}` });
      signal('ok');
      setCard(await getStationView(unitId));
      await refreshScans();
    } catch (e: unknown) {
      setUndoable(null);
      setLast(failedResult(e, 'The undo was refused'));
      signal('bad');
    } finally {
      setBusy(false);
    }
  }

  async function release() {
    // S2 (role spec §2): a hold placed on the floor is released through the
    // floor's own route; any other hold only by the desk (a Floor user is not
    // offered it).
    const holds = (card?.batch_holds ?? []).filter((h) => h.from_station || !floorOnly);
    if (!card || !holds.length || releaseNote.trim().length < 3) return;
    setBusy(true);
    try {
      for (const h of holds) {
        // A floor Release clears the hold only: no placer run, no auto-push (ruling 5 Dec 2026).
        if (h.from_station) {
          await releaseStationHold(card.unit_id, h.hold_id, { note: releaseNote.trim(), scanned_by: person, station });
        } else {
          await clearUnitHold(card.unit_id, h.hold_id, { evidence_kind: 'in_person', evidence_note: `${releaseNote.trim()} (${person}${station ? ` at ${station}` : ''})`, from_floor: true });
        }
      }
      setLast({ outcome: 'released', sentence: `Batch ${card.batch_number} released · ${clockTime()} · ${person} — “${releaseNote.trim()}”` });
      setReleaseNote('');
      signal('ok');
      setCard(await getStationView(card.unit_id));
      await refreshScans();
    } catch (e: unknown) {
      setLast(failedResult(e, 'The release was refused'));
      signal('bad');
    } finally {
      setBusy(false);
    }
  }

  async function hold() {
    if (!card?.expected || holdNote.trim().length < 3) return;
    setBusy(true);
    try {
      const result = await holdFromStation(card.unit_id, card.expected.position, person, station, holdNote.trim());
      setUndoable(null);
      setLast({ outcome: 'held', sentence: result.already_held ? alreadyHeldSentence(unitName(card), result) : `${unitName(card)} held at ${result.step?.name ?? 'this step'} · ${clockTime()} · ${person} — “${holdNote.trim()}” — it shows on Held with your name and the step.` });
      signal('ok');
      setHolding(false);
      setHoldNote('');
      setCard(await getStationView(card.unit_id));
      await refreshScans();
    } catch (e: unknown) {
      setLast(failedResult(e, 'The hold was refused'));
      signal('bad');
    } finally {
      setBusy(false);
    }
  }

  function chooseStation(e: React.FormEvent) {
    e.preventDefault();
    if (!station || !person.trim()) return;
    remember(STATION_KEY, station);
    remember(PERSON_KEY, person.trim());
    setChoosing(false);
  }

  const expectedLabel = card?.expected ? (card.expected_scan === 'arrived' ? `Arrived at ${card.expected.name}` : `Done — ${card.steps.find((s) => s.position === card.expected!.position + 1)?.name ? `to ${card.steps.find((s) => s.position === card.expected!.position + 1)!.name}` : 'route finished'}`) : null;

  return (
    <ProductionLayout footnote="Scan the ticket, then tap Arrived or Done to record it. DocketManager gets a batch only when it is pushed out with sending on.">
      {flash ? (
        <div
          data-testid="floor-flash"
          data-kind={flash}
          aria-hidden="true"
          style={{ position: 'fixed', inset: 0, zIndex: 50, pointerEvents: 'none', background: flash === 'ok' ? 'var(--sg-ok, #2e7d32)' : 'var(--sg-danger)', opacity: 0.35 }}
        />
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Floor</h1>
        <PageSentence page="floor" />
        {!choosing ? (
          <button type="button" onClick={() => setChoosing(true)} style={{ ...quiet, background: 'var(--sg-surface)', color: 'var(--sg-ink)', borderColor: 'var(--sg-line-2)', marginLeft: 'auto' }}>
            Station: {station} · you: {person} — change
          </button>
        ) : null}
      </div>

      {choosing ? (
        <form onSubmit={chooseStation} data-testid="choose-station" style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: 20, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
            This device is the station
            <select aria-label="Station" value={station} onChange={(e) => setStation(e.target.value)} style={{ padding: '10px 12px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', fontSize: 17, minHeight: 52, minWidth: 200, width: narrow ? '100%' : undefined }}>
              <option value="">Choose…</option>
              {STATIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
            Your name or initials (on every scan)
            <input aria-label="Your name" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="D." style={{ padding: '10px 12px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', fontSize: 17, minHeight: 52, width: narrow ? '100%' : 160 }} />
          </label>
          <button type="submit" disabled={!station || !person.trim()} style={{ ...go, minWidth: 0, minHeight: 52, fontSize: 17, width: narrow ? '100%' : undefined }}>
            Remember on this device
          </button>
          <span style={{ fontSize: 13, color: 'var(--sg-muted)', flexBasis: '100%' }}>Chosen once; the browser remembers it.</span>
        </form>
      ) : null}

      {!choosing ? (
        <section style={{ ...dark, padding: narrow ? '18px 16px' : dark.padding }} aria-label={`Station ${station}`}>
          <CameraScan onScanned={(text) => lookUp(text).catch(() => undefined)} disabled={busy} />
          {last ? (
            <div data-testid="last-scan" data-outcome={last.outcome} role={last.outcome === 'refused' ? 'alert' : 'status'} aria-live={last.outcome === 'refused' ? 'assertive' : 'polite'} style={{ ...resultBox, ...RESULT_COLOURS[last.outcome] }}>
              <span style={{ fontSize: 14, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.85 }}>{RESULT_LABELS[last.outcome]}</span>
              <span data-testid={last.outcome === 'refused' ? 'floor-refusal' : 'result-sentence'} style={{ fontSize: narrow ? 22 : 26, fontWeight: 700, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
                {last.sentence}
              </span>
              {undoable && clock < undoable.until ? (
                // F9 (4 Dec 2026): Undo sits inside the Recorded box, large, with
                // the seconds left in words and a bar that runs down.
                <div data-testid="floor-undo-box" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                  <button type="button" data-testid="floor-undo" onClick={() => undo().catch(() => undefined)} disabled={busy} style={{ ...go, alignSelf: narrow ? 'stretch' : 'flex-start', fontSize: 20, minHeight: 56 }}>
                    Undo ({Math.max(1, Math.ceil((undoable.until - clock) / 1000))} s) · batch {undoable.batchNumber}
                  </button>
                  <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: 'rgba(0,0,0,.2)', overflow: 'hidden' }}>
                    <div data-testid="floor-undo-countdown" style={{ height: 6, width: `${Math.max(0, Math.min(100, ((undoable.until - clock) / (undoable.seconds * 1000)) * 100))}%`, background: 'currentColor' }} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            {narrow ? null : <span style={{ ...mono, fontSize: 22, letterSpacing: 2 }}>▮▮▌▮▌▮▮▌</span>}
            <input
              ref={scanRef}
              aria-label="Scan the batch ticket"
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  lookUp(scan).catch(() => undefined);
                }
              }}
              placeholder={card ? 'Scan or type the next ticket' : 'Ticket code'}
              aria-describedby={card ? 'floor-scan-next floor-scan-help' : 'floor-scan-help'}
              autoComplete="off"
              autoCapitalize="characters"
              style={{ ...mono, flex: narrow ? '1 1 100%' : '1 1 320px', padding: '12px 14px', borderRadius: 8, border: '1px solid var(--sg-muted-2)', background: 'var(--sg-ink)', color: 'var(--sg-paper)', fontSize: 17, minHeight: 52 }}
            />
            <button type="button" onClick={() => lookUp(scan)} disabled={busy || !scan.trim()} style={{ ...quiet, width: narrow ? '100%' : undefined }}>
              Look up
            </button>
          </div>
          {card ? (
            // F8 (4 Dec 2026): the box is ready for the next ticket, not a failed lookup.
            <div id="floor-scan-next" data-testid="floor-scan-next" style={{ fontSize: 15, color: 'var(--sg-paper)', fontWeight: 600 }}>
              Found. Scan or type the next ticket here when it comes.
            </div>
          ) : null}
          <div id="floor-scan-help" data-testid="floor-scan-help" style={{ fontSize: 15, color: 'var(--sg-paper-muted)', marginTop: -6 }}>
            Scan the batch ticket's barcode when it arrives and when it leaves — with the camera above, a scanner, or the code typed here.
          </div>
          {card ? (
            <div data-testid="station-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'baseline' }}>
                {last ? null : <span style={{ ...mono, fontSize: 22, fontWeight: 700 }}>{unitName(card)}</span>}
                <span data-testid="station-card-meta" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
                  {card.stock ?? 'stock —'}
                  {card.steps.length ? ` · ${card.steps.length} steps` : ''} · {card.docket_number ? `Docket ${card.docket_number}` : 'not in DocketManager'}
                  {card.held ? ' · HELD' : ''}
                </span>
              </div>
              {card.held ? (
                <div data-testid="station-held" role="note" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 17, color: 'var(--sg-paper)', borderLeft: '4px solid var(--sg-danger)', paddingLeft: 12 }}>
                  <span data-testid="station-held-reason" style={{ fontWeight: 700 }}>
                    {heldSentence(card.batch_number, card.batch_holds ?? [])}
                  </span>
                  {(card.batch_holds ?? []).map((h) => (
                    <span key={h.hold_id} data-testid="station-held-when" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
                      {holdWhoWhenWhere(h, shopTimezone)}
                    </span>
                  ))}
                  {/* Fable on fe #189 (7 Dec 2026): the server refuses a release on a batch whose
                      every order is cancelled, so neither the next step nor the form shows. */}
                  {!card.all_lines_cancelled ? (
                  <span data-testid="station-held-next" style={{ fontSize: 15 }}>
                    {isShadowReader() ? ASK_ADMIN_NEXT_STEP : floorOnly && !(card.batch_holds ?? []).some((h) => h.from_station) ? DESK_RELEASES : RELEASE_NEXT_STEP}
                  </span>
                  ) : null}
                  {!card.all_lines_cancelled && floorOnly && (card.batch_holds ?? []).some((h) => !h.from_station) && (card.batch_holds ?? []).some((h) => h.from_station) ? (
                    <span data-testid="station-held-desk" style={{ fontSize: 15 }}>{DESK_RELEASES_OTHERS}</span>
                  ) : null}
                  {!isShadowReader() && !card.all_lines_cancelled && (!floorOnly || (card.batch_holds ?? []).some((h) => h.from_station)) ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <input aria-label="Release note" value={releaseNote} onChange={(e) => setReleaseNote(e.target.value)} placeholder="What was done (shows with your name)" style={{ flex: '1 1 260px', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--sg-muted-2)', background: 'var(--sg-ink)', color: 'var(--sg-paper)', font: 'inherit', minHeight: 44 }} />
                    <button type="button" data-testid="station-release" onClick={() => release().catch(() => undefined)} disabled={busy || releaseNote.trim().length < 3 || !(card.batch_holds ?? []).length} style={{ ...quiet, width: narrow ? '100%' : undefined }}>
                      Release batch {card.batch_number}
                    </button>
                    {releaseNote.trim().length < 3 ? (
                      // F6 (4 Dec 2026): never a silent button.
                      <span data-testid="station-release-why" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
                        Add a short note about what was done (3 characters or more).
                      </span>
                    ) : null}
                  </div>
                  ) : null}
                </div>
              ) : null}
              <NotePlacedLines rows={card.note_placed} tone="dark" />
              {card.line_holds?.length ? (
                <div data-testid="station-line-holds" role="note" style={{ fontSize: 15, color: 'var(--sg-paper)', borderLeft: '3px solid var(--sg-danger)', paddingLeft: 10 }}>
                  {lineHoldSentence(card.line_holds)}
                </div>
              ) : null}
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {card.steps.map((s) => (
                  <li key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={stepPill(s)}>
                      {s.position} · {s.name}
                      {s.state === 'at' ? ' — here' : s.state === 'done' ? ' ✓' : s.state === 'skipped' ? ' (skipped)' : ''}
                    </span>
                    {s.position < card.steps.length ? <span style={{ color: 'var(--sg-muted)' }}>→</span> : null}
                  </li>
                ))}
              </ol>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                {card.all_lines_cancelled ? (
                  // Item 2/4 (7 Dec 2026): every order on it is cancelled; the
                  // server refuses a scan or a hold, so neither is offered.
                  <span data-testid="station-all-cancelled" style={{ color: 'var(--sg-paper-line)', fontSize: 17 }}>
                    Every order on {unitName(card)} is cancelled, so nothing is recorded here.
                  </span>
                ) : card.held ? null : card.expected && expectedLabel ? (
                  // Clayton's walk on Deploy 3 (7 Dec 2026), item 4: a button the
                  // server would refuse is not shown. The server takes "arrived"
                  // only while the expected step is pending and "done" only
                  // while it is arrived (floor_service._check), so the card
                  // shows the one scan it will accept.
                  card.expected_scan === 'arrived' ? (
                    <button type="button" data-testid="scan-arrived" disabled={busy} onClick={() => press('arrived')} style={{ ...go, width: narrow ? '100%' : undefined }}>
                      Arrived at {card.expected.name}
                    </button>
                  ) : (
                    <button type="button" data-testid="scan-done" disabled={busy} onClick={() => press('done')} style={{ ...go, width: narrow ? '100%' : undefined }}>
                      {expectedLabel}
                    </button>
                  )
                ) : routeStanding(card) === 'none' ? (
                  // The result state above already says it in full; the card
                  // repeats it only when there is no result state to read.
                  last ? null : (
                    <span data-testid="station-no-route" style={{ color: 'var(--sg-paper-line)', fontSize: 17 }}>
                      {noRouteSentence(card.batch_number)}
                    </span>
                  )
                ) : card.marked_done_at ? (
                  <span data-testid="station-marked-done" style={{ color: 'var(--sg-ok-line)' }}>Marked done by hand — nothing more to scan.</span>
                ) : routeStanding(card) === 'finished' ? (
                  <span data-testid="station-finished" style={{ color: 'var(--sg-ok-line)' }}>The route is finished — nothing is expected.</span>
                ) : (
                  <span style={{ color: 'var(--sg-paper-line)' }}>Nothing is expected at this batch right now.</span>
                )}
                {!card.held && card.expected && !card.all_lines_cancelled && !isShadowReader() ? (
                  // W3 (Clayton's walk, 5 Dec 2026): Hold is on every found card
                  // with a step left to hold it at; with none, the sentence below
                  // says so and the button is not shown (item 4, 7 Dec 2026).
                  <button type="button" data-testid="station-hold-open" onClick={() => setHolding((h) => !h)} disabled={busy} style={{ ...quiet, marginLeft: narrow ? undefined : 'auto', width: narrow ? '100%' : undefined }}>
                    Hold this batch
                  </button>
                ) : null}
                {!card.held && !card.expected && !card.all_lines_cancelled && !isShadowReader() ? (
                  <span data-testid="station-hold-none" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
                    Nothing is left on its route to hold it at.
                  </span>
                ) : null}
              </div>
              {holding && card.expected && !card.held ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <input aria-label="Why" value={holdNote} onChange={(e) => setHoldNote(e.target.value)} placeholder="What is wrong (shows on Held with your name and the step)" style={{ flex: '1 1 320px', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--sg-muted-2)', background: 'var(--sg-ink)', color: 'var(--sg-paper)', font: 'inherit', minHeight: 44 }} />
                  <button type="button" onClick={hold} disabled={busy || holdNote.trim().length < 3} style={{ ...quiet, width: narrow ? '100%' : undefined }}>
                    Hold batch {card.batch_number}
                  </button>
                  {holdNote.trim().length < 3 ? (
                    <span data-testid="station-hold-why" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
                      Add a short note about what is wrong (3 characters or more).
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div style={{ color: 'var(--sg-paper-muted)', fontSize: 15 }}>Scan a ticket to see the batch's route and the next expected scan.</div>
          )}
          <div style={{ borderTop: '1px solid var(--sg-muted-2)', paddingTop: 12, fontSize: 14, color: 'var(--sg-paper-line)' }}>
            <span style={{ color: 'var(--sg-paper-muted)' }}>Last scans{station ? ` at ${station}` : ''}:</span>{' '}
            {scans.length ? (
              scans.slice(0, 6).map((s, i) => (
                <span key={`${s.at}-${i}`} style={{ marginRight: 14 }}>
                  <span style={mono}>{s.batch_number ?? '?'}</span> {s.scan === 'refused' ? 'refused' : s.scan === 'hold' ? 'held' : s.scan === 'released' ? 'released' : s.scan}
                  {s.step ? ` · ${s.step}` : ''}
                  {s.scan === 'hold' && s.detail.startsWith('held: ') ? ` — ${s.detail.slice('held: '.length)}` : ''}
                  {/* Wording 5 (functional audit B-G30, 7 Dec 2026): a refused scan says why. */}
                  {s.scan === 'refused' && s.detail ? <span data-testid="last-scan-refused-reason"> — {s.detail}</span> : null}
                  {s.scan === 'released' && s.detail.startsWith('released: ') ? ` — ${s.detail.slice('released: '.length)}` : ''} · {ageText(Math.max(0, Math.round((Date.now() - new Date(s.at).getTime()) / 1000)))} ago · {s.scanned_by}
                </span>
              ))
            ) : (
              <span>none yet</span>
            )}
          </div>
        </section>
      ) : null}
    </ProductionLayout>
  );
}

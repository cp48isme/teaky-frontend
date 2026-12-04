import { useState } from 'react';
import { LANE_SENTENCES, STATION_NAMES, changedLanes, isLane, laneWords, lanesOf, moveStep, routeWords, type LaneRouteMap } from '../../lib/lanes';
import { currentStationName } from '../../lib/stations';
import type { StationLabel } from '../../types/customJob';

/** The default route per lane (L11, 3 Dec 2026: "shop admins edit the lane
 * defaults themselves"; ruling 1 Dec 2026, station B). Each lane in plain
 * words with its stations in order; a person adds, removes, reorders or
 * changes a station, then saves with a confirmation that names every lane
 * changed. The server checks the routes (known stations, none twice, never
 * empty) and its refusal is shown in its own words. Batches already made keep
 * their route; the change is recorded with who made it. The parent keys this
 * component on the saved routes, so a save (or a reload) starts a fresh draft. */

const field: React.CSSProperties = { fontSize: 14, padding: '6px 8px', border: '1px solid var(--sg-line-3)', borderRadius: 6, background: 'var(--sg-surface)' };
const button: React.CSSProperties = { ...field, cursor: 'pointer', minHeight: 36 };
const primary: React.CSSProperties = { ...button, background: 'var(--sg-brand-stem)', color: 'var(--sg-surface)' };

export default function LaneRoutesEditor({
  routes,
  busy,
  onSave,
  stationNames,
}: {
  /** The routes as the server holds them; null while the settings load. */
  routes: LaneRouteMap | null;
  busy: boolean;
  /** Writes the whole map; resolves on success, rejects with the server's words. */
  onSave: (routes: LaneRouteMap) => Promise<void>;
  /** W9: the shop's current station names; a route keeps the known names and shows these. */
  stationNames?: StationLabel[];
}) {
  const shown = (station: string) => currentStationName(station, stationNames);
  const inWords = (steps: readonly string[]) => routeWords(steps.map(shown));
  const [draft, setDraft] = useState<LaneRouteMap>(routes ?? {});
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState<Record<string, string>>({});

  const lanes = lanesOf(draft);
  const changed = changedLanes(routes ?? {}, draft);

  function setSteps(lane: string, steps: string[]) {
    setDraft((all) => ({ ...all, [lane]: steps }));
  }

  async function save() {
    try {
      await onSave(draft);
    } finally {
      setConfirming(false);
    }
  }

  if (routes === null) return <div style={{ color: 'var(--sg-muted)' }}>Loading the routes…</div>;
  if (lanes.length === 0) return <div style={{ color: 'var(--sg-muted)' }} data-testid="no-lane-routes">The server sent no lane routes for this shop.</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {lanes.map((lane) => {
        const steps = draft[lane] ?? [];
        const free = STATION_NAMES.filter((s) => !steps.includes(s));
        const pick = adding[lane] && free.includes(adding[lane] as (typeof STATION_NAMES)[number]) ? adding[lane] : (free[0] ?? '');
        const words = laneWords(lane);
        return (
          <div key={lane} data-testid="lane-route" data-lane={lane} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--sg-line)', paddingTop: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>{words}</h3>
              {isLane(lane) ? <span style={{ fontSize: 13, color: 'var(--sg-muted)' }}>{LANE_SENTENCES[lane]}</span> : null}
            </div>
            <ol style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {steps.map((step, i) => (
                <li key={`${step}-${i}`} data-testid="route-step">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <select
                      aria-label={`${words} step ${i + 1}`}
                      value={step}
                      disabled={busy}
                      style={field}
                      onChange={(e) => setSteps(lane, steps.map((s, j) => (j === i ? e.target.value : s)))}
                    >
                      {STATION_NAMES.filter((s) => s === step || !steps.includes(s)).map((s) => (
                        <option key={s} value={s}>
                          {shown(s)}
                        </option>
                      ))}
                    </select>
                    <button type="button" aria-label={`Move ${step} earlier in ${words}`} style={button} disabled={busy || i === 0} onClick={() => setSteps(lane, moveStep(steps, i, -1))}>
                      Earlier
                    </button>
                    <button type="button" aria-label={`Move ${step} later in ${words}`} style={button} disabled={busy || i === steps.length - 1} onClick={() => setSteps(lane, moveStep(steps, i, 1))}>
                      Later
                    </button>
                    <button type="button" aria-label={`Remove ${step} from ${words}`} style={button} disabled={busy} onClick={() => setSteps(lane, steps.filter((_, j) => j !== i))}>
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {steps.length === 0 ? <div style={{ fontSize: 13, color: 'var(--sg-warn)' }}>No stations: a route needs at least one.</div> : null}
            {free.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <select aria-label={`Station to add to ${words}`} value={pick} disabled={busy} style={field} onChange={(e) => setAdding((all) => ({ ...all, [lane]: e.target.value }))}>
                  {free.map((s) => (
                    <option key={s} value={s}>
                      {shown(s)}
                    </option>
                  ))}
                </select>
                <button type="button" style={button} disabled={busy || !pick} onClick={() => setSteps(lane, [...steps, pick])}>
                  Add station to {words}
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
      {confirming ? (
        <div role="dialog" aria-modal="false" aria-label="Save the lane routes" data-testid="lane-routes-confirm" style={{ border: '1px solid var(--sg-line-2)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 600 }}>Save these routes?</div>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {changed.map((lane) => (
              <li key={lane} data-testid="lane-route-change">
                {laneWords(lane)}: {inWords(routes?.[lane] ?? [])} becomes {inWords(draft[lane] ?? [])}
              </li>
            ))}
          </ul>
          <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>New batches get these routes. Batches already made keep theirs. The change is recorded with your name.</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={primary} disabled={busy} onClick={save}>
              Yes, save the routes
            </button>
            <button type="button" style={button} disabled={busy} onClick={() => setConfirming(false)}>
              Not now
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={primary} disabled={busy || changed.length === 0} onClick={() => setConfirming(true)}>
            Save routes…
          </button>
          <button type="button" style={button} disabled={busy || changed.length === 0} onClick={() => setDraft(routes ?? {})}>
            Undo my edits
          </button>
        </div>
      )}
    </div>
  );
}

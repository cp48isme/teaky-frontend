import { ageSeconds, ageText } from '../../lib/production';
import { PATH_STEPS, pathStepLabel, type Path } from '../../types/path';
import { holdReasonWords } from '../../lib/holds';

/** The path strip (C1, step-in report 28 Nov 2026): every order, unit and
 * batch shows the one path — received → pooled → batched → pushed out → in
 * production → shipped — with the current step lit and, beneath it, what it
 * waits on and since when. A cancelled thing shows that alone. `compact`
 * is the row form: the dots and the lit step's name, the waiting line on
 * one line after it. Nothing here is a control. */

const STEP_INDEX: Record<string, number> = Object.fromEntries(PATH_STEPS.map((s, i) => [s.step, i]));

/** One wait in words: a hold's code becomes the shop's words (floor walk
 * 4 Dec 2026, F2: "hold person_hold" read as a code). */
export function waitWords(what: string): string {
  const hold = /^hold (\S+)$/.exec(what);
  if (hold) return `held: ${holdReasonWords(hold[1]!)}`;
  // W4 (Clayton's walk, 5 Dec 2026): a route step's state in words, not "at 2 Press".
  const step = /^(at|out to|next) (\d+) (.+)$/.exec(what);
  if (step) {
    const name = `step ${step[2]} ${step[3]}`;
    if (step[1] === 'at') return `${name} (arrived, not done yet)`;
    if (step[1] === 'out to') return `${name} (out at a vendor)`;
    return `${name} (not started)`;
  }
  return what;
}

/** Every wait, in words — never "and N more" (F2). */
export function waitingText(path: Path): string {
  if (!path.waiting_on.length) return '';
  const each = path.waiting_on.map((w) => {
    const since = w.since ? ` · ${ageText(ageSeconds(w.since))}` : '';
    const who = w.on_whom ? ` · on ${w.on_whom}` : '';
    return `${waitWords(w.what)}${since}${who}`;
  });
  return `waits on ${each.join('; ')}`;
}

export default function PathStrip({ path, compact = false, testId = 'path-strip', waitingOverride }: { path: Path | null | undefined; compact?: boolean; testId?: string; waitingOverride?: string }) {
  if (!path) return null;
  const lit = path.step === 'cancelled' ? -1 : (STEP_INDEX[path.step] ?? -1);
  const sinceText = path.since ? `${ageText(ageSeconds(path.since))} ago` : '';
  // Deploy 5: a batch whose own state says what it waits on better than its
  // path (an empty open batch: "empty: it will take the next matching line").
  const waiting = waitingOverride ?? waitingText(path);
  const label = `Path: ${pathStepLabel(path.step)}${sinceText ? `, since ${sinceText}` : ''}${waiting ? `; ${waiting}` : ''}`;
  if (path.step === 'cancelled') {
    return (
      <div data-testid={testId} data-step="cancelled" aria-label={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: compact ? 12 : 13 }}>
        <span style={{ display: 'inline-block', padding: '1px 8px', borderRadius: 999, background: 'var(--sg-pill, #e5e7eb)', color: 'var(--sg-muted-2, #4b5563)', fontWeight: 500 }}>Cancelled</span>
        {sinceText ? <span style={{ color: 'var(--sg-muted, #6b7280)' }}>{sinceText}</span> : null}
      </div>
    );
  }
  return (
    <div data-testid={testId} data-step={path.step} aria-label={label} style={{ display: 'flex', flexDirection: compact ? 'row' : 'column', flexWrap: 'wrap', alignItems: compact ? 'center' : 'flex-start', gap: compact ? 8 : 4, fontSize: compact ? 12 : 13 }}>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', rowGap: 4, alignItems: 'center', gap: compact ? 3 : 0, maxWidth: '100%' }} aria-hidden="true">
        {PATH_STEPS.map((s, i) => {
          const done = i < lit;
          const current = i === lit;
          return (
            <li key={s.step} style={{ display: 'flex', alignItems: 'center' }}>
              <span
                data-path-step={s.step}
                data-lit={current ? 'true' : undefined}
                title={s.label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: compact ? 0 : '2px 8px',
                  borderRadius: 999,
                  background: current ? 'var(--sg-stem, #2f6f4e)' : 'transparent',
                  color: current ? 'var(--sg-surface, #fff)' : done ? 'var(--sg-ink, #1f2937)' : 'var(--sg-muted, #6b7280)',
                  fontWeight: current ? 600 : 400,
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ display: 'inline-block', width: compact ? 8 : 7, height: compact ? 8 : 7, borderRadius: 999, background: current ? 'var(--sg-surface, #fff)' : done ? 'var(--sg-stem, #2f6f4e)' : 'var(--sg-line-2, #d4d4d8)', flex: 'none' }} />
                {compact ? null : s.label}
              </span>
              {i < PATH_STEPS.length - 1 && !compact ? <span style={{ display: 'inline-block', width: 14, height: 1, background: i < lit ? 'var(--sg-stem, #2f6f4e)' : 'var(--sg-line-2, #d4d4d8)' }} /> : null}
            </li>
          );
        })}
      </ol>
      <span data-testid={`${testId}-current`} style={{ fontWeight: 500 }}>
        {pathStepLabel(path.step)}
        {sinceText ? <span style={{ color: 'var(--sg-muted, #6b7280)', fontWeight: 400 }}> · {sinceText}</span> : null}
      </span>
      {waiting ? (
        <span data-testid={`${testId}-waiting`} style={{ color: 'var(--sg-muted, #6b7280)', overflowWrap: 'anywhere', minWidth: 0 }}>
          {waiting}
        </span>
      ) : null}
    </div>
  );
}

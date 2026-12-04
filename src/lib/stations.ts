import type { StationLabel } from '../types/customJob';

/** Station names (W9, 3 Dec 2026). A shop may give each known station its
 * own name; a recorded step keeps the name it was recorded under and is shown
 * with the current one beside it, never rewritten. Pure. */

/** The shop's current name for a station recorded as `recorded`; the
 * recorded name itself when it is not renamed or not a known station. */
export function currentStationName(recorded: string, labels: readonly StationLabel[] | null | undefined): string {
  const found = (labels ?? []).find((l) => l.station === recorded);
  return found && found.name.trim() ? found.name : recorded;
}

/** A recorded step: "Press (now 'Offset 1')" once renamed, else "Press". */
export function recordedStepLabel(recorded: string, labels: readonly StationLabel[] | null | undefined): string {
  const now = currentStationName(recorded, labels);
  return now === recorded ? recorded : `${recorded} (now '${now}')`;
}

/** A route step as a screen shows it: a step not yet reached reads as the
 * station's current name; a step already recorded (arrived, done, skipped)
 * keeps its recorded name with the current one beside it. */
export function stepLabel(step: { name: string; state: string }, labels: readonly StationLabel[] | null | undefined): string {
  return step.state === 'pending' ? currentStationName(step.name, labels) : recordedStepLabel(step.name, labels);
}

import { describe, expect, it } from 'vitest';
import { currentStationName, recordedStepLabel, stepLabel } from '../stations';

/** W9 (3 Dec 2026): a station renamed by the shop. A recorded step keeps the
 * name it was recorded under, shown with the current one; a step not yet
 * reached reads as the current name. */

const labels = [
  { station: 'Prepress', name: 'Prepress' },
  { station: 'Press', name: 'Offset 1' },
];

describe('station names', () => {
  it('the current name of a renamed station; the recorded name otherwise', () => {
    expect(currentStationName('Press', labels)).toBe('Offset 1');
    expect(currentStationName('Prepress', labels)).toBe('Prepress');
    expect(currentStationName('Bindery', labels)).toBe('Bindery');
    expect(currentStationName('Press', undefined)).toBe('Press');
  });

  it("a recorded step reads \"Press (now 'Offset 1')\"", () => {
    expect(recordedStepLabel('Press', labels)).toBe("Press (now 'Offset 1')");
    expect(recordedStepLabel('Prepress', labels)).toBe('Prepress');
  });

  it('a pending step reads as the current name; a recorded one keeps its own', () => {
    expect(stepLabel({ name: 'Press', state: 'pending' }, labels)).toBe('Offset 1');
    for (const state of ['at', 'done', 'skipped']) {
      expect(stepLabel({ name: 'Press', state }, labels)).toBe("Press (now 'Offset 1')");
    }
  });
});

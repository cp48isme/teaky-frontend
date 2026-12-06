import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DeskHold, { NAME_UNREAD } from '../DeskHold';

/** Fix 4 (Clayton's word, 6 Dec 2026): the desk's hold names the signed-in
 * person; when that name cannot be read, nothing is held and the page says so. */

const holdFromStation = vi.fn(() => Promise.resolve({}));
const getStationView = vi.fn();
vi.mock('../../../api/production', () => ({
  getStationView: (...a: unknown[]) => getStationView(...(a as [])),
  holdFromStation: (...a: unknown[]) => holdFromStation(...(a as [])),
}));
// The answer is made when the hold asks for it, so a failed read is never left unhandled.
let current: () => Promise<unknown> | null = () => null;
vi.mock('../../../lib/currentUser', () => ({ loadCurrentUser: () => current(), resetCurrentUser: vi.fn() }));

afterEach(() => {
  holdFromStation.mockClear();
  getStationView.mockClear();
});

async function tryHold() {
  const onHeld = vi.fn();
  render(<DeskHold unitId="u-101" name="Batch 101" onHeld={onHeld} buttonStyle={{}} />);
  await userEvent.click(screen.getByTestId('desk-hold-open'));
  await userEvent.type(screen.getByLabelText('What is wrong'), 'wrong stock');
  await userEvent.click(screen.getByTestId('desk-hold'));
  return onHeld;
}

describe("the desk's hold when the person's name cannot be read", () => {
  it.each([
    ['not signed in', () => null],
    ['the read fails', () => Promise.reject(new Error('offline'))],
    ['no name and no email', () => Promise.resolve({ display_name: '  ', email: '' })],
  ])('%s: nothing is held, and the page says why', async (_case, answer) => {
    current = answer;
    const onHeld = await tryHold();
    expect(await screen.findByTestId('desk-hold-result')).toHaveTextContent(NAME_UNREAD);
    expect(NAME_UNREAD).toBe('Your name could not be read, so nothing was held. Sign in again, then try once more.');
    expect(holdFromStation).not.toHaveBeenCalled();
    expect(getStationView).not.toHaveBeenCalled();
    expect(onHeld).not.toHaveBeenCalled();
  });

  it('falls back to the email when there is no display name', async () => {
    current = () => Promise.resolve({ display_name: null, email: 'desk@example.test' });
    getStationView.mockResolvedValue({ expected: { position: 2, name: 'Press' } });
    await tryHold();
    expect(await screen.findByTestId('desk-hold-result')).toHaveTextContent('Batch 101 is held at Press');
    expect(holdFromStation).toHaveBeenCalledWith('u-101', 2, 'desk@example.test', 'Desk', 'wrong stock');
  });
});

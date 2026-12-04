import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeldNotice from '../HeldNotice';
import NoteButton from '../NoteButton';
import type { OpenHold } from '../../../types/production';

vi.mock('../../../api/releaseUnits', () => ({ clearUnitHold: vi.fn() }));

/** Never a dead button (floor walk 4 Dec 2026, F6; L11): a button a required
 * field blocks says why beside it, and the words stay until it is filled. */

const hold: OpenHold = { hold_id: 'h-1', reason: 'person_hold', why: 'Something', opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z', step: 'step 2 Press', line_item_id: null, order_id: null, order_ref: null };

afterEach(cleanup);

describe('never a dead button', () => {
  it('Release: the reason shows beside the button until the note is long enough', async () => {
    render(
      <MemoryRouter>
        <HeldNotice unitId="u-101" name="Batch 101" holds={[hold]} canRelease />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('held-release')).toBeDisabled();
    expect(screen.getByTestId('held-release-hint')).toHaveTextContent('Add a short note about what was done');
    await userEvent.type(screen.getByLabelText('Release note for Batch 101'), 'ok');
    expect(screen.getByTestId('held-release-hint')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Release note for Batch 101'), '!');
    expect(screen.queryByTestId('held-release-hint')).toBeNull();
    expect(screen.getByTestId('held-release')).toBeEnabled();
  });

  it('a note: the reason shows until the note has text', async () => {
    render(<NoteButton save={vi.fn()} what="Batch 101" />);
    await userEvent.click(screen.getByTestId('note'));
    expect(screen.getByTestId('note-save')).toBeDisabled();
    expect(screen.getByTestId('note-hint')).toHaveTextContent('Write the note first.');
    await userEvent.type(screen.getByRole('textbox'), 'plate remade');
    expect(screen.queryByTestId('note-hint')).toBeNull();
    expect(screen.getByTestId('note-save')).toBeEnabled();
  });
});

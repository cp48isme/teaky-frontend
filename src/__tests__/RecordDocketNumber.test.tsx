import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RecordDocketNumber from '../components/production/RecordDocketNumber';
import { hasProductionRules } from '../lib/roles';
import { ApiError } from '../api/client';

/** qm56 (Clayton's ruling 6 Dec 2026): "Record Docket number" on the order and
 * batch pages, admin only, with a required reason; the server's words, done
 * or refused, are shown as they are. */

const recordDocketNumber = vi.fn();
vi.mock('../api/docketNumber', () => ({ recordDocketNumber: (...args: unknown[]) => recordDocketNumber(...args) }));

function open(target: 'order' | 'batch', current: string | null = null) {
  const onRecorded = vi.fn();
  render(<RecordDocketNumber target={target} id="t-1" current={current} onRecorded={onRecorded} />);
  fireEvent.click(screen.getByTestId('docket-number-open'));
  return onRecorded;
}

describe('hasProductionRules (main\'s helper, fe #204) gates Record Docket number', () => {
  it('is the admins only, as production:rules is on the server', () => {
    expect(hasProductionRules(['printer_admin'])).toBe(true);
    expect(hasProductionRules(['super_admin'])).toBe(true);
    for (const role of ['shadow_reader', 'portal_admin', 'end_user', 'sales_rep', 'store_creator']) {
      expect(hasProductionRules([role])).toBe(false);
    }
  });
});

describe('RecordDocketNumber', () => {
  it('stays off until there is a number and a reason of three characters', () => {
    open('order');
    const submit = screen.getByTestId('docket-number-submit');
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('docket-number-input'), { target: { value: '90001' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('docket-number-reason'), { target: { value: 'ab' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('docket-number-reason'), { target: { value: 'keyed by hand' } });
    expect(submit).not.toBeDisabled();
  });

  it('sends the trimmed number and reason and shows the sentence the server wrote', async () => {
    recordDocketNumber.mockResolvedValueOnce({ record: null, replaced_number: null, moved: null, sentence: 'Recorded: order RGI-1001 is DocketManager order #90001. Teaky will not send it again.' });
    const onRecorded = open('order');
    fireEvent.change(screen.getByTestId('docket-number-input'), { target: { value: ' 90001 ' } });
    fireEvent.change(screen.getByTestId('docket-number-reason'), { target: { value: ' Alyssa keyed it by hand ' } });
    fireEvent.click(screen.getByTestId('docket-number-submit'));
    expect(await screen.findByTestId('docket-number-result')).toHaveTextContent('Recorded: order RGI-1001 is DocketManager order #90001.');
    expect(recordDocketNumber).toHaveBeenCalledWith('order', 't-1', { docket_order_number: '90001', reason: 'Alyssa keyed it by hand' });
    expect(onRecorded).toHaveBeenCalledTimes(1);
  });

  it('shows a refusal in the server’s own words and records nothing', async () => {
    recordDocketNumber.mockRejectedValueOnce(new ApiError(409, 'DocketManager order #90001 is already recorded on order RGI-1000; not recorded twice. Check the number.'));
    const onRecorded = open('batch');
    fireEvent.change(screen.getByTestId('docket-number-input'), { target: { value: '90001' } });
    fireEvent.change(screen.getByTestId('docket-number-reason'), { target: { value: "Andrew's tool pushed it" } });
    fireEvent.click(screen.getByTestId('docket-number-submit'));
    await waitFor(() => expect(screen.getByTestId('docket-number-refusal')).toHaveTextContent('already recorded on order RGI-1000; not recorded twice.'));
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('says what a correction does when a number is already recorded', () => {
    open('batch', '90001');
    expect(screen.getByText('Now recorded: #90001. A new number replaces it; the old record is kept.')).toBeInTheDocument();
  });
});

import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RecordDocketNumber from '../components/production/RecordDocketNumber';
import WithdrawDocketNumber from '../components/production/WithdrawDocketNumber';
import OrderReleasePanel from '../components/orders/OrderReleasePanel';
import { useOrderRelease } from '../hooks/orders/useOrderRelease';
import { anOrder } from '../components/orders/__tests__/orderFixture';

/** #406 for Deploy 6 (Fable, 8 Dec 2026): the controls the refusal sentences
 * name exist — recording on the portal job, and withdrawing — and the older
 * link asks for a reason and sends it. */

const recordDocketNumber = vi.fn();
const withdrawDocketNumber = vi.fn();
vi.mock('../api/docketNumber', () => ({
  recordDocketNumber: (...args: unknown[]) => recordDocketNumber(...args),
  withdrawDocketNumber: (...args: unknown[]) => withdrawDocketNumber(...args),
}));
const linkReleasedOrder = vi.fn();
vi.mock('../api/orders', () => ({
  linkReleasedOrder: (...args: unknown[]) => linkReleasedOrder(...args),
  releaseOrder: vi.fn(),
  confirmReleaseNotFound: vi.fn(),
}));
vi.mock('../api/mis', () => ({ getOrderSyncStatus: vi.fn(), manualPushOrder: vi.fn() }));
vi.mock('../api/products', () => ({ getProduct: vi.fn() }));
vi.mock('../components/orders/ReleaseUnitsPanel', () => ({ default: () => <div data-testid="release-units" /> }));

describe('recording on the portal job', () => {
  it("calls the batch route with the portal job's shipment", async () => {
    recordDocketNumber.mockResolvedValueOnce({
      sentence: 'Recorded: the portal job of order ORD-1 is DocketManager order #94004, in batch 1, its own. Teaky will not push it out again.',
    });
    render(<RecordDocketNumber target="portal_job" id="ship-1" />);
    fireEvent.click(screen.getByRole('button', { name: "Record the portal job's number" }));
    expect(screen.getByText(/It gets its own batch when you record its number; nothing is sent\./)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('docket-number-input'), { target: { value: '94004' } });
    fireEvent.change(screen.getByTestId('docket-number-reason'), { target: { value: 'Alyssa keyed it by hand' } });
    fireEvent.click(screen.getByTestId('docket-number-submit'));
    await waitFor(() => expect(recordDocketNumber).toHaveBeenCalledTimes(1));
    expect(recordDocketNumber).toHaveBeenCalledWith('batch', 'ship-1', {
      docket_order_number: '94004',
      reason: 'Alyssa keyed it by hand',
    });
    expect(await screen.findByTestId('docket-number-result')).toHaveTextContent('in batch 1, its own');
  });
});

describe('withdrawing a number recorded by mistake', () => {
  it('needs a reason of three characters, then calls the route and shows its sentence', async () => {
    withdrawDocketNumber.mockResolvedValueOnce({
      withdrawn_number: '94013',
      sentence: 'Withdrawn: batch 101 no longer carries DocketManager order #94013. The old record is kept.',
    });
    render(<WithdrawDocketNumber target="batch" id="u-101" current="94013" />);
    fireEvent.click(screen.getByTestId('withdraw-open'));
    const submit = screen.getByTestId('withdraw-submit');
    fireEvent.change(screen.getByTestId('withdraw-reason'), { target: { value: 'ab' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId('withdraw-reason'), { target: { value: 'typed the wrong batch' } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(withdrawDocketNumber).toHaveBeenCalledTimes(1));
    expect(withdrawDocketNumber).toHaveBeenCalledWith('batch', 'u-101', { reason: 'typed the wrong batch' });
    expect(await screen.findByTestId('withdraw-result')).toHaveTextContent(
      'Withdrawn: batch 101 no longer carries DocketManager order #94013. The old record is kept.',
    );
  });
});

function panelActions(overrides = {}) {
  return {
    sync: { tone: 'none', headline: '', next: null, reason: null } as never,
    priceHoldStands: false,
    pushing: false,
    handleManualPush: vi.fn(),
    afterRelease: vi.fn(),
    releasing: false,
    linkNumber: '85954',
    setLinkNumber: vi.fn(),
    linkReason: '',
    setLinkReason: vi.fn(),
    handleRelease: vi.fn(),
    handleLinkRelease: vi.fn(),
    handleReleaseNotFound: vi.fn(),
    ...overrides,
  };
}

describe('the older link asks for a reason', () => {
  const needsHuman = { headline: 'Needs a person', next: 'Check DocketManager', canRelease: true, needsHuman: true, state: 'needs_human', tone: 'human' } as never;

  it('keeps the link off, with a hint, until a reason of three characters is typed', () => {
    const { rerender } = render(
      <OrderReleasePanel order={anOrder()} release={needsHuman} actions={panelActions()} reload={vi.fn()} canLink />,
    );
    const link = screen.getByRole('button', { name: 'It is there — record the number' });
    expect(link).toBeDisabled();
    expect(screen.getByTestId('link-reason-hint')).toHaveTextContent('Type why (3 characters or more).');
    rerender(
      <OrderReleasePanel
        order={anOrder()}
        release={needsHuman}
        actions={panelActions({ linkReason: 'found it in DocketManager' })}
        reload={vi.fn()}
        canLink
      />,
    );
    expect(screen.getByRole('button', { name: 'It is there — record the number' })).toBeEnabled();
  });

  it('sends the reason with the number', async () => {
    linkReleasedOrder.mockResolvedValueOnce(anOrder());
    const deps = {
      order: null,
      syncStatus: null,
      setOrder: vi.fn(),
      setSyncStatus: vi.fn(),
      reload: vi.fn(() => Promise.resolve()),
      refreshSync: vi.fn(),
    };
    const { result } = renderHook(() => useOrderRelease('o-1', deps));
    act(() => {
      result.current.setLinkNumber('85954');
      result.current.setLinkReason('found it in DocketManager');
    });
    await act(async () => {
      await result.current.handleLinkRelease();
    });
    expect(linkReleasedOrder).toHaveBeenCalledWith('o-1', {
      dm_order_number: '85954',
      reason: 'found it in DocketManager',
    });
  });
});

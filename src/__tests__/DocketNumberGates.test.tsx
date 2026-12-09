import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OrderReleasePanel from '../components/orders/OrderReleasePanel';
import { anOrder } from '../components/orders/__tests__/orderFixture';
import { offersWithdrawOnBatch, offersWithdrawOnOrder, withdrawShownOnOrder } from '../lib/docketNumber';

/** #406 (Fable, 8 Dec 2026): Withdraw shows only where a person recorded the
 * number (the backend's boolean, from the live recording); the older link
 * shows only to production:rules, not to whoever may release. */

vi.mock('../components/orders/ReleaseUnitsPanel', () => ({ default: () => <div data-testid="release-units" /> }));

describe('Withdraw is offered only where a person recorded the number', () => {
  it('on an order', () => {
    expect(offersWithdrawOnOrder({ dm_order_id: '91111', docket_number_recorded_by_person: true })).toBe(true);
    expect(offersWithdrawOnOrder({ dm_order_id: '91111', docket_number_recorded_by_person: false })).toBe(false);
    expect(offersWithdrawOnOrder({ dm_order_id: '91111' })).toBe(false);
    expect(offersWithdrawOnOrder({ dm_order_id: null, docket_number_recorded_by_person: true })).toBe(false);
  });

  it('on a batch', () => {
    expect(offersWithdrawOnBatch({ docket_number: '94013', docket_number_recorded_by_person: true, cancelled: false })).toBe(true);
    expect(offersWithdrawOnBatch({ docket_number: '94013', docket_number_recorded_by_person: false, cancelled: false })).toBe(false);
    expect(offersWithdrawOnBatch({ docket_number: '94013', cancelled: false })).toBe(false);
    expect(offersWithdrawOnBatch({ docket_number: '94013', docket_number_recorded_by_person: true, cancelled: true })).toBe(false);
    expect(offersWithdrawOnBatch({ docket_number: null, docket_number_recorded_by_person: true, cancelled: false })).toBe(false);
  });
});

function actions() {
  return {
    sync: { tone: 'none', headline: '', next: null, reason: null } as never,
    priceHoldStands: false,
    pushing: false,
    handleManualPush: vi.fn(),
    afterRelease: vi.fn(),
    releasing: false,
    linkNumber: '85954',
    setLinkNumber: vi.fn(),
    linkReason: 'found it in DocketManager',
    setLinkReason: vi.fn(),
    handleRelease: vi.fn(),
    handleLinkRelease: vi.fn(),
    handleReleaseNotFound: vi.fn(),
  };
}

const needsHuman = { headline: 'Needs a person', next: 'Check DocketManager', canRelease: true, needsHuman: true, state: 'needs_human', tone: 'human' } as never;

describe("the order page's Withdraw is gated on production rules too", () => {
  const recorded = { dm_order_id: '91111', docket_number_recorded_by_person: true };

  it('is absent for a Desk sign-in even where a person recorded the number', () => {
    expect(withdrawShownOnOrder(recorded, ['desk'])).toBe(false);
    expect(withdrawShownOnOrder(recorded, [])).toBe(false);
  });

  it('is shown to production:rules where a person recorded the number', () => {
    expect(withdrawShownOnOrder(recorded, ['printer_admin'])).toBe(true);
    expect(withdrawShownOnOrder({ ...recorded, docket_number_recorded_by_person: false }, ['printer_admin'])).toBe(false);
  });
});

describe('the older link is gated on production rules', () => {
  it('is not shown without production:rules, even where the release is', () => {
    render(<OrderReleasePanel order={anOrder()} release={needsHuman} actions={actions()} reload={vi.fn()} canLink={false} />);
    expect(screen.getByRole('button', { name: 'Release to production' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'It is there — record the number' })).toBeNull();
    expect(screen.queryByTestId('link-reason')).toBeNull();
    expect(screen.getByRole('button', { name: 'Not there — allow a new release' })).toBeInTheDocument();
  });

  it('is shown with production:rules', () => {
    render(<OrderReleasePanel order={anOrder()} release={needsHuman} actions={actions()} reload={vi.fn()} canLink />);
    expect(screen.getByRole('button', { name: 'It is there — record the number' })).toBeEnabled();
    expect(screen.getByTestId('link-reason')).toBeInTheDocument();
  });
});

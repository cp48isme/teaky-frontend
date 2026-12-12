import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shopLocale } from '../shopTime';
import { ShopTimezoneForTests } from '../../contexts/ShopTimezoneContext';
import OrderFollowUpsPanel, { doneLine } from '../../components/orders/OrderFollowUpsPanel';
import OrderSummaryPanel from '../../components/orders/OrderSummaryPanel';
import { anOrder } from '../../components/orders/__tests__/orderFixture';

/** Dates PR 2 (13 Dec 2026): the screens that still said a stored instant in
 * the browser's zone say it in the shop's, in the format they always used.
 * One instant, 2026-12-09T03:44Z, is 21:44 CST on 8 Dec and 03:44 UTC on
 * 9 Dec. The browser's zone is forced to one that reads the other day, so a
 * pass cannot come from the runner's zone agreeing with the shop's. */

vi.mock('../../api/orders', () => ({ markFollowUpDone: vi.fn() }));

const AT = '2026-12-09T03:44:00Z';
const CHICAGO = 'America/Chicago';
// Tokyo reads 9 Dec 12:44 (against Chicago's 8 Dec); Honolulu reads 8 Dec
// 17:44 (against UTC's 9 Dec).
const BROWSER_AGAINST_CHICAGO = 'Asia/Tokyo';
const BROWSER_AGAINST_UTC = 'Pacific/Honolulu';

// vi.stubEnv writes process.env.TZ, which Node applies to Date and Intl at
// once; vi.unstubAllEnvs puts the runner's zone back.
function forceBrowserZone(zone: string): void {
  vi.stubEnv('TZ', zone);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
}

const doneTask = { key: 'settle_payment', text: 'Payment to settle.', done: true, done_at: AT, done_reason: 'refunded by hand in Stripe' };

describe('shop-local dates on the screens left in the browser zone (PR 2)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shopLocale keeps the toLocale* format and moves only the zone', () => {
    forceBrowserZone(BROWSER_AGAINST_CHICAGO);
    // What the old call said: the same format in the (forced) browser zone.
    expect(shopLocale(AT, BROWSER_AGAINST_CHICAGO, 'date', 'en-GB', { day: 'numeric', month: 'short' })).toBe('9 Dec');
    expect(shopLocale(AT, CHICAGO, 'date', 'en-GB', { day: 'numeric', month: 'short' })).toBe('8 Dec');
    expect(shopLocale(AT, CHICAGO, 'time', 'en-US', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('21:44');
    expect(shopLocale(AT, CHICAGO, 'dateTime', 'en-US')).toBe('12/8/2026, 9:44:00 PM');
    forceBrowserZone(BROWSER_AGAINST_UTC);
    expect(shopLocale(AT, 'UTC', 'date', 'en-GB', { day: 'numeric', month: 'short' })).toBe('9 Dec');
    expect(shopLocale(AT, 'UTC', 'dateTime', 'en-US')).toBe('12/9/2026, 3:44:00 AM');
  });

  it('says nothing with no zone, an unknown zone or a bad instant', () => {
    forceBrowserZone(BROWSER_AGAINST_CHICAGO);
    expect(shopLocale(AT, null, 'dateTime')).toBe('');
    expect(shopLocale(AT, 'Not/AZone', 'dateTime')).toBe('');
    expect(shopLocale('not a date', CHICAGO, 'dateTime')).toBe('');
  });

  it('a done follow-up on the order page reads the shop\'s day', () => {
    forceBrowserZone(BROWSER_AGAINST_CHICAGO);
    expect(doneLine(doneTask, CHICAGO)).toBe('Done 8 Dec: refunded by hand in Stripe');
    render(
      <ShopTimezoneForTests zone={CHICAGO}>
        <OrderFollowUpsPanel order={{ id: 'o-1', follow_ups: [doneTask] }} onChanged={() => {}} canClose />
      </ShopTimezoneForTests>,
    );
    expect(screen.getByTestId('follow-up-done-settle_payment')).toHaveTextContent('Done 8 Dec: refunded by hand in Stripe');
  });

  it('a done follow-up reads 9 Dec for a UTC shop, and leaves the day out with no zone', () => {
    forceBrowserZone(BROWSER_AGAINST_UTC);
    expect(doneLine(doneTask, 'UTC')).toBe('Done 9 Dec: refunded by hand in Stripe');
    expect(doneLine(doneTask, null)).toBe('Done: refunded by hand in Stripe');
    render(
      <ShopTimezoneForTests zone="UTC">
        <OrderFollowUpsPanel order={{ id: 'o-1', follow_ups: [doneTask] }} onChanged={() => {}} canClose />
      </ShopTimezoneForTests>,
    );
    expect(screen.getByTestId('follow-up-done-settle_payment')).toHaveTextContent('Done 9 Dec: refunded by hand in Stripe');
  });

  it('the order summary\'s Placed reads the shop\'s day: 8 Dec in Chicago, 9 Dec in UTC', () => {
    forceBrowserZone(BROWSER_AGAINST_CHICAGO);
    const chicago = render(
      <ShopTimezoneForTests zone={CHICAGO}>
        <OrderSummaryPanel order={anOrder({ placed_at: AT })} portalName="The Raphael Hotel" placedBy="Dana" />
      </ShopTimezoneForTests>,
    );
    const chicagoText = new Date(AT).toLocaleString(undefined, { timeZone: CHICAGO });
    expect(chicagoText).not.toBe(new Date(AT).toLocaleString(undefined, { timeZone: BROWSER_AGAINST_CHICAGO }));
    expect(chicago.getByText(chicagoText)).toBeInTheDocument();
    chicago.unmount();

    forceBrowserZone(BROWSER_AGAINST_UTC);
    const utc = render(
      <ShopTimezoneForTests zone="UTC">
        <OrderSummaryPanel order={anOrder({ placed_at: AT })} portalName="The Raphael Hotel" placedBy="Dana" />
      </ShopTimezoneForTests>,
    );
    const utcText = new Date(AT).toLocaleString(undefined, { timeZone: 'UTC' });
    expect(utcText).not.toBe(new Date(AT).toLocaleString(undefined, { timeZone: BROWSER_AGAINST_UTC }));
    expect(utc.getByText(utcText)).toBeInTheDocument();
  });
});

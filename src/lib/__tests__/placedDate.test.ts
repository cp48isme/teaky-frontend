import { describe, expect, it } from 'vitest';
import { shopCalendarDate, shopCalendarDayLong, shopPlacedText } from '../shopTime';
import { ageSeconds, ageText } from '../production';
import { placedWords } from '../../pages/production/WhereaboutsPage';
import { orderReceivedAt } from '../../pages/production/AllChannelOrdersPage';
import type { Order } from '../../types/order';

/** The date fix (16 Dec 2026): Taylor orders dated 16 Dec read 15 Dec in
 * Teaky — a date held as midnight UTC said on Chicago's clock. A
 * day-precision placed_at is said as its date alone, the same date whether
 * the backend held it as the shop's midnight (new rows) or midnight UTC
 * (rows written before the fix). */

const CHICAGO = 'America/Chicago';
const SHOP_MIDNIGHT = '2026-12-16T06:00:00+00:00'; // 16 Dec 00:00 CST
const LEGACY_UTC_MIDNIGHT = '2026-12-16T00:00:00+00:00'; // read 15 Dec 18:00 CST
const SUMMER_SHOP_MIDNIGHT = '2026-06-01T05:00:00+00:00'; // 1 Jun 00:00 CDT

describe('a day-precision placed_at', () => {
  it('is the named date in Chicago for both the shop midnight and the legacy UTC midnight', () => {
    expect(shopCalendarDate(SHOP_MIDNIGHT, CHICAGO, 'en-US')).toBe('12/16/2026');
    expect(shopCalendarDate(LEGACY_UTC_MIDNIGHT, CHICAGO, 'en-US')).toBe('12/16/2026');
    expect(shopCalendarDate(SUMMER_SHOP_MIDNIGHT, CHICAGO, 'en-US')).toBe('6/1/2026');
  });

  it('is the named date on a UTC shop too', () => {
    expect(shopCalendarDate(LEGACY_UTC_MIDNIGHT, 'UTC', 'en-US')).toBe('12/16/2026');
  });

  it('says nothing with no zone or an unreadable instant', () => {
    expect(shopCalendarDate(SHOP_MIDNIGHT, null)).toBe('');
    expect(shopCalendarDate('not a date', CHICAGO)).toBe('');
  });

  it('is said with no clock time on the order page; an instant keeps its clock', () => {
    expect(shopPlacedText(SHOP_MIDNIGHT, 'day', CHICAGO, 'en-US')).toBe('12/16/2026');
    expect(shopPlacedText(LEGACY_UTC_MIDNIGHT, 'day', CHICAGO, 'en-US')).toBe('12/16/2026');
    // a real instant (a PageDNA email at 19:30 CST) keeps its zone and clock
    expect(shopPlacedText('2026-12-17T01:30:00+00:00', 'instant', CHICAGO, 'en-US')).toBe('12/16/2026, 7:30:00 PM');
    // an older backend sends no precision: the instant as before
    expect(shopPlacedText('2026-12-17T01:30:00+00:00', undefined, CHICAGO, 'en-US')).toBe('12/16/2026, 7:30:00 PM');
  });

  it('is the long day on the whereabouts header, never an age from a midnight', () => {
    expect(shopCalendarDayLong(LEGACY_UTC_MIDNIGHT, CHICAGO)).toBe('16 Dec 2026');
    expect(placedWords({ placed_at: SHOP_MIDNIGHT, placed_at_precision: 'day' }, CHICAGO)).toBe('placed 16 Dec 2026');
    const now = new Date('2026-12-16T18:43:00Z'); // 12:43 CST
    expect(placedWords({ placed_at: '2026-12-16T15:43:00+00:00', placed_at_precision: 'instant' }, CHICAGO, now)).toBe('placed 3 h ago');
  });
});

describe('ages', () => {
  it('count from the shop midnight, not six hours earlier', () => {
    const now = new Date('2026-12-16T18:43:00Z'); // 12:43 CST on 16 Dec
    expect(ageText(ageSeconds(SHOP_MIDNIGHT, now))).toBe('13 h');
    expect(ageText(ageSeconds(LEGACY_UTC_MIDNIGHT, now))).toBe('19 h');
    // a day later, the shop midnight is "1 d"
    expect(ageText(ageSeconds(SHOP_MIDNIGHT, new Date('2026-12-17T18:43:00Z')))).toBe('1 d');
  });
});

describe('the All Channel Orders Received column', () => {
  const line = (received_at: string | null) => ({ received_at }) as Order['line_items'][number];

  it('is the earliest line received_at, not the Taylor date', () => {
    const order = {
      placed_at: SHOP_MIDNIGHT,
      line_items: [line('2026-12-16T15:10:00+00:00'), line('2026-12-16T14:05:00+00:00'), line(null)],
    };
    expect(orderReceivedAt(order)).toBe('2026-12-16T14:05:00+00:00');
  });

  it('falls back to placed_at only when no line carries one', () => {
    expect(orderReceivedAt({ placed_at: SHOP_MIDNIGHT, line_items: [line(null)] })).toBe(SHOP_MIDNIGHT);
  });
});

import { describe, expect, it } from 'vitest';
import { sameShopDay, shopDateTime, shopDay, shopDayLong, shopMonthDayTime, shopTime, shopWhen } from '../shopTime';
import { holdWhoWhenWhere } from '../holds';
import { recordedNotSentBadge } from '../recordedNotSent';
import type { BatchPageAuditEntry } from '../../types/batchPage';
import { markedDoneLine } from '../../pages/production/BatchPage';
import { markedDoneCardText } from '../../pages/production/BatchesPage';

/** Shop-local dates (Clayton's Deploy 5 walk, 8 Dec 2026): one instant,
 * 2026-12-09T03:44Z, is 21:44 CST on 8 Dec. A Chicago shop reads 8 Dec, a UTC
 * shop 9 Dec, whatever the runner's zone; with no zone, nothing. */
const AT = '2026-12-09T03:44:00Z';
const CHICAGO = 'America/Chicago';

describe('shopTime', () => {
  it('reads the instant across midnight UTC in the shop\'s zone', () => {
    expect(shopDay(AT, CHICAGO)).toBe('8 Dec');
    expect(shopDayLong(AT, CHICAGO)).toBe('8 Dec 2026');
    expect(shopTime(AT, CHICAGO)).toBe('21:44');
    expect(shopDateTime(AT, CHICAGO)).toBe('8 Dec 21:44');
    expect(shopMonthDayTime(AT, CHICAGO)).toBe('Dec 8 21:44');
    expect(shopDay(AT, 'UTC')).toBe('9 Dec');
    expect(shopDateTime(AT, 'UTC')).toBe('9 Dec 03:44');
  });

  it('keeps the shop\'s day across both DST changes', () => {
    expect(shopDay('2026-11-01T05:30:00Z', CHICAGO)).toBe('1 Nov');
    expect(shopDay('2026-11-01T06:30:00Z', CHICAGO)).toBe('1 Nov');
    expect(shopDay('2026-03-08T05:59:00Z', CHICAGO)).toBe('7 Mar');
  });

  it('spells every month as the server does: "Sep", never "Sept"', () => {
    expect(shopDay('2026-09-15T12:00:00Z', CHICAGO)).toBe('15 Sep');
    expect(shopDayLong('2026-09-15T12:00:00Z', CHICAGO)).toBe('15 Sep 2026');
    expect(shopDateTime('2026-09-15T12:00:00Z', CHICAGO)).toBe('15 Sep 07:00');
    expect(shopMonthDayTime('2026-09-15T12:00:00Z', CHICAGO)).toBe('Sep 15 07:00');
    expect(shopDay('2026-09-15T12:00:00Z', CHICAGO)).not.toContain('Sept');
    const all = Array.from({ length: 12 }, (_, m) => shopDay(new Date(Date.UTC(2026, m, 15, 12)).toISOString(), 'UTC'));
    expect(all).toEqual(['15 Jan', '15 Feb', '15 Mar', '15 Apr', '15 May', '15 Jun', '15 Jul', '15 Aug', '15 Sep', '15 Oct', '15 Nov', '15 Dec']);
  });

  it('says nothing with no zone, an unknown zone or a bad instant: never the browser\'s zone', () => {
    expect(shopDay(AT, null)).toBe('');
    expect(shopDateTime(AT, null)).toBe('');
    expect(shopDay(AT, 'Not/AZone')).toBe('');
    expect(shopDay('not a date', CHICAGO)).toBe('');
    expect(sameShopDay(AT, new Date(AT), null)).toBe(false);
  });

  it('says the clock alone on the shop\'s same day, else day and clock', () => {
    const sameEvening = new Date('2026-12-09T05:00:00Z'); // 23:00 CST, 8 Dec
    expect(shopWhen(AT, sameEvening, CHICAGO)).toBe('21:44');
    expect(shopWhen(AT, sameEvening, 'UTC')).toBe('03:44');
    const nextMorning = new Date('2026-12-09T15:00:00Z'); // 09:00 CST, 9 Dec
    expect(shopWhen(AT, nextMorning, CHICAGO)).toBe('8 Dec 21:44');
  });
});

describe('the batch and hold words on the shop\'s clock', () => {
  const nextMorning = new Date('2026-12-09T15:00:00Z');
  it('Chicago reads 8 Dec; no zone leaves the time out', () => {
    expect(holdWhoWhenWhere({ opened_by: 'D.', opened_at: AT, step: 'step 2 Press' }, CHICAGO)).toBe('held by D. · 8 Dec 21:44 · at step 2 Press');
    expect(holdWhoWhenWhere({ opened_by: 'D.', opened_at: AT, step: null }, null)).toBe('held by D.');
    const entry: BatchPageAuditEntry = { id: 'a', action: 'release_unit_push_recorded_not_sent', timestamp: AT, user_id: null, user_name: 'Andrew Hanlin', details: null };
    expect(recordedNotSentBadge(entry, null, CHICAGO, nextMorning)).toBe('Recorded, not sent · 8 Dec 21:44 · by Andrew Hanlin');
    expect(recordedNotSentBadge(entry, null, null, nextMorning)).toBe('Recorded, not sent · by Andrew Hanlin');
    expect(markedDoneLine({ marked_done_at: AT, marked_done_by_id: 'me' }, 'me', CHICAGO, nextMorning)).toBe('Marked done 8 Dec 21:44 by you; nothing more to do');
    expect(markedDoneLine({ marked_done_at: AT, marked_done_by_id: 'me' }, 'me', null, nextMorning)).toBe('Marked done by you; nothing more to do');
    expect(markedDoneCardText({ marked_done_at: AT, marked_done_by_id: 'x', marked_done_by_name: 'Dana' }, 'me', CHICAGO)).toBe('Marked done 8 Dec by Dana');
    expect(markedDoneCardText({ marked_done_at: AT, marked_done_by_id: 'x', marked_done_by_name: 'Dana' }, 'me', 'UTC')).toBe('Marked done 9 Dec by Dana');
    expect(markedDoneCardText({ marked_done_at: AT, marked_done_by_id: 'x', marked_done_by_name: 'Dana' }, 'me', null)).toBe('Marked done by Dana');
  });
});

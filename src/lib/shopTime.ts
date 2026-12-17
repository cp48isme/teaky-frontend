import type { components } from '../types/generated/api';

/** Shop-local dates (Clayton's Deploy 5 walk, 8 Dec 2026: batch 113, cancelled
 * at 21:44 CST on 8 Dec, read "Cancelled 9 Dec"). A stored instant is said in
 * the shop's zone — ProductionShell.shop_timezone, held by ShopTimezoneContext
 * — never in the browser's. With no zone known, every function here answers
 * '' and the screen shows only the server's finished words. */

/** The month names the server prints (Python's %b): one spelling everywhere,
 * never a locale's ("Sept" in en-GB) — Fable, 11 Dec 2026. */
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function parts(iso: string, tz: string | null): Record<string, string> | null {
  if (!tz) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  try {
    const out: Record<string, string> = {};
    for (const p of new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(at)) {
      out[p.type] = p.value;
    }
    // The month by number, named from the fixed list; the day unpadded
    // ("8 Dec", as the server says it), whatever the format pads it to.
    const month = MONTH_NAMES[Number(out.month) - 1];
    if (!month) return null;
    out.month = month;
    out.day = String(Number(out.day));
    return out;
  } catch {
    // An unknown zone name: say nothing rather than guess a zone.
    return null;
  }
}

/** "8 Dec": the shop's day of the instant; '' with no zone. */
export function shopDay(iso: string, tz: string | null): string {
  const p = parts(iso, tz);
  return p ? `${p.day} ${p.month}` : '';
}

/** "8 Dec 2026": the shop's day with its year; '' with no zone. */
export function shopDayLong(iso: string, tz: string | null): string {
  const p = parts(iso, tz);
  return p ? `${p.day} ${p.month} ${p.year}` : '';
}

/** "21:44": the shop's clock; '' with no zone. */
export function shopTime(iso: string, tz: string | null): string {
  const p = parts(iso, tz);
  return p ? `${p.hour}:${p.minute}` : '';
}

/** "8 Dec 21:44": the shop's day and clock; '' with no zone. */
export function shopDateTime(iso: string, tz: string | null): string {
  const p = parts(iso, tz);
  return p ? `${p.day} ${p.month} ${p.hour}:${p.minute}` : '';
}

/** "Nov 5 09:12": month first, as the channel orders list has always said
 * it, on the shop's clock; '' with no zone. */
export function shopMonthDayTime(iso: string, tz: string | null): string {
  const p = parts(iso, tz);
  return p ? `${p.month} ${p.day} ${p.hour}:${p.minute}` : '';
}

/** Which of the three toLocale* calls a screen has always made. */
export type LocaleForm = 'date' | 'time' | 'dateTime';

/** An instant said exactly as toLocaleDateString ('date'), toLocaleTimeString
 * ('time') or toLocaleString ('dateTime') said it, with the same locales and
 * options, in the shop's zone instead of the browser's (dates PR 2, 13 Dec
 * 2026). '' with no zone, an unreadable instant, or an unknown zone name. */
export function shopLocale(
  iso: string,
  tz: string | null,
  form: LocaleForm,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (!tz) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  try {
    if (form === 'date') return at.toLocaleDateString(locales, { ...options, timeZone: tz });
    if (form === 'time') return at.toLocaleTimeString(locales, { ...options, timeZone: tz });
    return at.toLocaleString(locales, { ...options, timeZone: tz });
  } catch {
    // An unknown zone name: say nothing rather than guess a zone.
    return '';
  }
}

/** How much of an order's placed_at its channel sent (backend date fix,
 * 16 Dec 2026): 'day' for Taylor, whose Created is a calendar date. */
export type PlacedAtPrecision = components['schemas']['PlacedAtPrecision'];

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/** The calendar date a day-precision instant names, said as
 * toLocaleDateString says it, with no clock time (date fix, 16 Dec 2026:
 * Taylor's 16 Dec read "15 Dec 6:00 PM" in Chicago). Read at noon of the
 * day, so the date is the same whether the backend held it as midnight in
 * the shop's zone (new rows) or as midnight UTC (rows written before the
 * fix): either way noon falls inside the named day for any zone within
 * ±12 h. '' with no zone or an unreadable instant. */
export function shopCalendarDate(
  iso: string,
  tz: string | null,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  return shopLocale(new Date(at + HALF_DAY_MS).toISOString(), tz, 'date', locales, options);
}

/** "16 Dec 2026": the calendar date a day-precision instant names, read at
 * noon of it as shopCalendarDate is; '' with no zone. */
export function shopCalendarDayLong(iso: string, tz: string | null): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  return shopDayLong(new Date(at + HALF_DAY_MS).toISOString(), tz);
}

/** placed_at as the order page says it: the date alone for a day-precision
 * channel, else the date and clock as toLocaleString says them; both in the
 * shop's zone, '' with none. */
export function shopPlacedText(
  iso: string,
  precision: PlacedAtPrecision | null | undefined,
  tz: string | null,
  locales?: Intl.LocalesArgument,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (precision === 'day') return shopCalendarDate(iso, tz, locales, options);
  return shopLocale(iso, tz, 'dateTime', locales, options);
}

/** True when both instants fall on the same day in the shop's zone. */
export function sameShopDay(iso: string, now: Date, tz: string | null): boolean {
  const a = parts(iso, tz);
  const b = parts(now.toISOString(), tz);
  return !!a && !!b && a.year === b.year && a.month === b.month && a.day === b.day;
}

/** "21:44" today, else "8 Dec 21:44", in the shop's zone; '' with no zone. */
export function shopWhen(iso: string, now: Date, tz: string | null): string {
  return sameShopDay(iso, now, tz) ? shopTime(iso, tz) : shopDateTime(iso, tz);
}

import { DateTime } from 'luxon';
import type { LocalDay, Window } from '../shared/types/time.types';

/**
 * Parses an ISO 8601 timestamp that must carry an explicit offset (`Z` or `±HH:mm`).
 * @param value Timestamp string, e.g. `2027-03-01T08:00:00+07:00`.
 * @returns Epoch milliseconds, or `null` when the offset is missing or the value is invalid.
 */
export function parseIsoWithOffset(value: string): number | null {
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const dt = DateTime.fromISO(value, { setZone: true });
  return dt.isValid ? dt.toMillis() : null;
}

/**
 * Finds the local calendar day of an instant in a given time zone (independent of the host zone).
 * @param instant Epoch milliseconds.
 * @param zone IANA time zone, e.g. `Asia/Ho_Chi_Minh`.
 * @returns Local date `YYYY-MM-DD` and ISO weekday (1 = Monday … 7 = Sunday).
 */
export function localDayOf(instant: number, zone: string): LocalDay {
  const dt = DateTime.fromMillis(instant, { zone });
  return { date: dt.toISODate()!, isoWeekday: dt.weekday };
}

/**
 * Turns local wall-clock times on a date (e.g. opening hours, a shift) into an absolute window.
 * @param date Local date `YYYY-MM-DD`.
 * @param startTime Local start time `HH:mm` or `HH:mm:ss`.
 * @param endTime Local end time `HH:mm` or `HH:mm:ss`.
 * @param zone IANA time zone.
 * @returns Half-open window `[start, end)` in epoch milliseconds.
 */
export function windowOn(
  date: string,
  startTime: string,
  endTime: string,
  zone: string,
): Window {
  const at = (time: string) =>
    DateTime.fromISO(`${date}T${time}`, { zone }).toMillis();
  return { start: at(startTime), end: at(endTime) };
}

/**
 * Covers one whole local day, from local midnight to the next local midnight.
 * @param date Local date `YYYY-MM-DD`.
 * @param zone IANA time zone.
 * @returns Half-open window `[start, end)` in epoch milliseconds.
 */
export function dayWindow(date: string, zone: string): Window {
  const start = DateTime.fromISO(date, { zone });
  return { start: start.toMillis(), end: start.plus({ days: 1 }).toMillis() };
}

/**
 * Formats an instant as ISO 8601 in a time zone, for API responses.
 * @param instant Epoch milliseconds or a `Date`.
 * @param zone IANA time zone.
 * @returns e.g. `2027-03-01T08:00:00.000+07:00`.
 */
export function formatLocal(instant: number | Date, zone: string): string {
  const ms = typeof instant === 'number' ? instant : instant.getTime();
  return DateTime.fromMillis(ms, { zone }).toISO()!;
}

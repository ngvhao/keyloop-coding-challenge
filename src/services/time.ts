import { DateTime } from 'luxon';

export interface Window {
  start: number;
  end: number;
}

/** Epoch ms, or null when the offset is missing or the value is invalid. */
export function parseIsoWithOffset(value: string): number | null {
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const dt = DateTime.fromISO(value, { setZone: true });
  return dt.isValid ? dt.toMillis() : null;
}

export function localDayOf(
  instant: number,
  zone: string,
): { date: string; isoWeekday: number } {
  const dt = DateTime.fromMillis(instant, { zone });
  return { date: dt.toISODate()!, isoWeekday: dt.weekday };
}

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

export function dayWindow(date: string, zone: string): Window {
  const start = DateTime.fromISO(date, { zone });
  return { start: start.toMillis(), end: start.plus({ days: 1 }).toMillis() };
}

export function formatLocal(instant: number | Date, zone: string): string {
  const ms = typeof instant === 'number' ? instant : instant.getTime();
  return DateTime.fromMillis(ms, { zone }).toISO()!;
}

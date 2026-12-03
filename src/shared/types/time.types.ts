/** Half-open interval `[start, end)` in epoch milliseconds. */
export interface Window {
  start: number;
  end: number;
}

/** A calendar day in the app time zone. */
export interface LocalDay {
  date: string;
  isoWeekday: number;
}

/**
 * Every time people see in Resigna is Indian Standard Time (IST, UTC+05:30).
 * Stored timestamps stay UTC; only what is shown goes through here.
 * India has no daylight saving, so the offset is fixed.
 */
export const IST_ZONE = 'Asia/Kolkata';
export const IST_LABEL = 'IST';
const IST_OFFSET_MS = 330 * 60_000;

type Input = Date | string | number;
const toDate = (v: Input) => (v instanceof Date ? v : new Date(v));

/** Formats an instant in IST. Pass any Intl options; the time zone is always IST. */
export function formatIST(v: Input, options: Intl.DateTimeFormatOptions, locale = 'en-IN'): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: IST_ZONE }).format(toDate(v));
}

/** "24 Dec 2026" */
export const istDate = (v: Input) =>
  formatIST(v, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-GB');

/** "3:05 pm" */
export const istTime = (v: Input) => formatIST(v, { hour: 'numeric', minute: '2-digit' }, 'en-IN');

/** "24 Dec 2026, 3:05 pm IST" */
export const istDateTime = (v: Input) => `${istDate(v)}, ${istTime(v)} ${IST_LABEL}`;

/** The IST calendar day of an instant, as "YYYY-MM-DD". */
export function istDay(v: Input = new Date()): string {
  return new Date(toDate(v).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The IST hour of day (0-23). */
export const istHour = (v: Input = new Date()) =>
  new Date(toDate(v).getTime() + IST_OFFSET_MS).getUTCHours();

/** Whole IST calendar days from `from` to `to` (0 = same IST day). */
export function istDaysBetween(from: Input, to: Input = new Date()): number {
  return Math.round((Date.parse(istDay(to)) - Date.parse(istDay(from))) / 86_400_000);
}

/** An instant as the value a datetime-local input wants, in IST. */
export const toISTInputValue = (v: Input) =>
  new Date(toDate(v).getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);

/** The reverse: a datetime-local value typed in IST back to an ISO instant. */
export function fromISTInputValue(value: string): string | null {
  const d = new Date(`${value}:00+05:30`.replace(/:00:00\+/, ':00+'));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

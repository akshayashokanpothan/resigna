import type { PlanMethod } from '../types/planner.types';

/** Business days a survey stays open (fixed; the planner doesn't ask). */
export const SURVEY_OPEN_DAYS = 10;

export interface TimelineInput {
  method: PlanMethod;
  /** Planned start, YYYY-MM-DD. */
  start: string;
  sample: number;
  sessionsPerWeek: number;
  recruitDays: number;
  analysisDays: number;
}

export interface Timeline {
  recruitFrom: string;
  fieldworkFrom: string;
  fieldworkTo: string;
  analysisTo: string;
  /** Business days of fieldwork. */
  fieldworkDays: number;
  /** Fieldwork is more than 10 weeks: worth splitting into rounds. */
  long: boolean;
}

const DAY = 86_400_000;

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
};
const format = (t: number) => new Date(t).toISOString().slice(0, 10);
const isWeekend = (t: number) => {
  const dow = new Date(t).getUTCDay();
  return dow === 0 || dow === 6;
};

/** The same day, or the next Monday when it falls on a weekend. */
export function nextBusinessDay(iso: string): string {
  let t = parse(iso);
  while (isWeekend(t)) t += DAY;
  return format(t);
}

/** `days` business days after `iso` (0 = the day itself, moved off a weekend). */
export function addBusinessDays(iso: string, days: number): string {
  let t = parse(nextBusinessDay(iso));
  let left = Math.max(0, Math.floor(days));
  while (left > 0) {
    t += DAY;
    if (!isWeekend(t)) left--;
  }
  return format(t);
}

export function addDays(iso: string, days: number): string {
  return format(parse(iso) + Math.floor(days) * DAY);
}

/**
 * Dates for each stage. Recruiting runs in calendar days from the start;
 * fieldwork runs in business days at the planned pace; analysis follows.
 * A survey stays open for a fixed number of business days instead.
 */
export function buildTimeline(i: TimelineInput): Timeline {
  const fieldworkFrom = nextBusinessDay(addDays(i.start, i.recruitDays));
  const perDay = Math.max(i.sessionsPerWeek, 1) / 5;
  const fieldworkDays =
    i.method === 'survey'
      ? SURVEY_OPEN_DAYS
      : Math.max(1, Math.ceil(Math.max(i.sample, 1) / perDay));
  const fieldworkTo = addBusinessDays(fieldworkFrom, fieldworkDays - 1);
  const analysisTo = addBusinessDays(fieldworkTo, Math.max(i.analysisDays, 0));
  return {
    recruitFrom: i.start,
    fieldworkFrom,
    fieldworkTo,
    analysisTo,
    fieldworkDays,
    long: fieldworkDays > 50,
  };
}

/** "12 Dec" style, in the reader's own words (no time zone: these are dates). */
export function shortDate(iso: string): string {
  return new Date(parse(iso)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

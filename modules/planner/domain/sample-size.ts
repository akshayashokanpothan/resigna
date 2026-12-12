import type { PlanMethod } from '../types/planner.types';

export interface SampleAdvice {
  /** People to include in total. */
  recommended: number;
  /** Per group (interview, usability test) or per group at the chosen margin (survey). */
  perGroup: number;
  groups: number;
  /** A sensible range to stay within, in total. */
  min: number;
  max: number;
  /** Surveys: how many to invite, expecting about three in ten to answer. */
  invites: number | null;
  /** One or two plain sentences on why this number. */
  why: string;
}

/** Share of people invited to a survey who answer, for the invite estimate. */
export const SURVEY_RESPONSE_RATE = 0.3;

const Z_95 = 1.96;

/** Respondents needed for a margin of error at 95% confidence, worst case (p = 0.5). */
export function surveySample(marginPct: number): number {
  const e = Math.min(Math.max(marginPct, 1), 20) / 100;
  return Math.ceil((Z_95 * Z_95 * 0.25) / (e * e));
}

/**
 * How many people a study should reach. Interviews and usability tests stop
 * teaching you new things after a handful per group (about 5 to 8), so the
 * advice scales with the number of groups, not with ambition. Surveys need a
 * count that gives a margin of error you can live with.
 */
export function adviseSample(
  method: PlanMethod,
  groupCount: number,
  marginPct: number,
): SampleAdvice {
  const groups = Math.max(1, Math.min(groupCount, 10));
  if (method === 'survey') {
    const perGroup = surveySample(marginPct);
    const recommended = perGroup * groups;
    return {
      recommended,
      perGroup,
      groups,
      min: surveySample(15) * groups,
      max: surveySample(5) * groups,
      invites: Math.ceil(recommended / SURVEY_RESPONSE_RATE),
      why:
        groups > 1
          ? `${perGroup} answers per group gives about ±${marginPct}% at 95% confidence when you compare groups. Expect about 3 in 10 invitees to answer.`
          : `${perGroup} answers gives about ±${marginPct}% at 95% confidence. Expect about 3 in 10 invitees to answer.`,
    };
  }
  const perGroup = method === 'usability_test' ? 5 : 6;
  const recommended = perGroup * groups;
  const why =
    method === 'usability_test'
      ? 'Five people per group usually surface most of the usability problems. Add another round rather than more people in this one.'
      : 'Six people per group is where interviews usually start repeating themselves. Stop earlier if the last two add nothing new, and add people if a group still surprises you.';
  return {
    recommended,
    perGroup,
    groups,
    min: 5 * groups,
    max: 8 * groups,
    invites: null,
    why: groups > 1 ? `${why} Counted for ${groups} groups.` : why,
  };
}

/** The target in use: a person's own number, or the recommendation. */
export function targetSample(advice: SampleAdvice, own: number | null): number {
  return own && own > 0 ? own : advice.recommended;
}

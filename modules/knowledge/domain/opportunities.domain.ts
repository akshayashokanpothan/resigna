import type {
  Decision,
  DecisionStatus,
  InsightRisk,
  Opportunity,
  OpportunityKind,
  OpportunityPriority,
} from '../types/knowledge.types';

export const OPPORTUNITY_KIND_LABELS: Record<OpportunityKind, string> = {
  how_might_we: 'How might we',
  opportunity: 'Opportunity',
  problem: 'Problem',
  recommendation: 'Recommendation',
  hypothesis: 'Hypothesis',
};

export const PRIORITY_LABELS: Record<OpportunityPriority, string> = {
  now: 'Now',
  next: 'Next',
  later: 'Later',
};

export const DECISION_STATUS: Record<
  DecisionStatus,
  { label: string; tone: 'info' | 'success' | 'danger' | 'neutral' }
> = {
  proposed: { label: 'Proposed', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  superseded: { label: 'Superseded', tone: 'neutral' },
};

export const RISK_LABELS: Record<InsightRisk, string> = {
  rejected: 'Insight dismissed',
  no_evidence: 'No evidence left',
};

const PRIORITY_ORDER: (OpportunityPriority | null)[] = ['now', 'next', 'later', null];

/** Suggestions first, then by priority (now, next, later, none), newest first within each. */
export function sortOpportunities(list: Opportunity[]): Opportunity[] {
  return [...list].sort(
    (a, b) =>
      Number(b.validationStatus === 'suggested') - Number(a.validationStatus === 'suggested') ||
      PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

/** Current decisions first (proposed, accepted, rejected), superseded ones last. */
export function sortDecisions(list: Decision[]): Decision[] {
  return [...list].sort(
    (a, b) =>
      Number(a.status === 'superseded') - Number(b.status === 'superseded') ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

/** For each insight: the accepted opportunities and the decisions that rest on it. */
export function usageByInsight(
  opportunities: Opportunity[],
  decisions: Decision[],
): Map<string, { opportunities: Opportunity[]; decisions: Decision[] }> {
  const map = new Map<string, { opportunities: Opportunity[]; decisions: Decision[] }>();
  const entry = (id: string) => {
    let e = map.get(id);
    if (!e) map.set(id, (e = { opportunities: [], decisions: [] }));
    return e;
  };
  for (const o of opportunities) {
    if (o.validationStatus !== 'accepted') continue;
    for (const id of o.insightIds) entry(id).opportunities.push(o);
  }
  for (const d of decisions) for (const id of d.insightIds) entry(id).decisions.push(d);
  return map;
}

/** Decisions that could replace this one: any other that isn't itself superseded. */
export function supersedeCandidates(decision: Decision, all: Decision[]): Decision[] {
  return all.filter((d) => d.id !== decision.id && d.status !== 'superseded');
}

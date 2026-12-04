export type PlanId = 'free' | 'pro' | 'atlas';
export type PaidPlanId = Exclude<PlanId, 'free'>;
export type BillingInterval = 'month' | 'year';

export interface PlanInfo {
  id: PlanId;
  name: string;
  tagline: string;
  /** Rupees per seat per month, GST included. Yearly billing is two months free. */
  monthlyPrice: number;
  /** Short rows for the plan card. */
  highlights: string[];
}

/**
 * The plans (Akshay, 3 Dec 2026; /mnt/project-files/roadmap/phase8-plan.md, "Pricing decision").
 * Never gate the evidence chain; gate what costs money (Claude, transcription) and what
 * serves teams (cross-study knowledge, controls).
 */
export const PLANS: Record<PlanId, PlanInfo> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'For trying Resigna on a real study.',
    monthlyPrice: 0,
    highlights: [
      'Resigna Basic engine (rule based)',
      'Up to 3 people and 3 active projects',
      '120 transcription minutes a month',
      'FigJam plugin and 1 meeting source',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'For researchers who want Claude beside the evidence.',
    monthlyPrice: 799,
    highlights: [
      'Claude Haiku and Sonnet (about ₹250 of AI per seat a month)',
      'Unlimited people, projects and transcription',
      'FigJam and Figma two-way sync, Miro, Meet, Zoom, Teams',
      'Related evidence across studies, comments',
    ],
  },
  atlas: {
    id: 'atlas',
    name: 'Atlas',
    tagline: 'For teams building a shared research memory.',
    monthlyPrice: 1499,
    highlights: [
      'Everything in Pro, with Claude Opus deep runs (about ₹500 of AI per seat)',
      'Gap and contradiction cards, knowledge search over all studies',
      'API and personal tokens',
      'Retention rules and consent history, priority support',
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ['free', 'pro', 'atlas'];
export const PAID_PLANS: PaidPlanId[] = ['pro', 'atlas'];
export const TRIAL_DAYS = 7;
export const GRACE_DAYS = 7;

/** Yearly billing is two months free. */
export function yearlyPrice(plan: PlanId): number {
  return PLANS[plan].monthlyPrice * 10;
}

/** Price per seat for one billing period. */
export function periodPrice(plan: PlanId, interval: BillingInterval): number {
  return interval === 'year' ? yearlyPrice(plan) : PLANS[plan].monthlyPrice;
}

/** Per month, what a yearly seat works out to. */
export function yearlyPerMonth(plan: PlanId): number {
  return Math.round(yearlyPrice(plan) / 12);
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export interface FeatureRow {
  label: string;
  values: Record<PlanId, string>;
  /** Shown as "coming soon" until the privacy work (8e) ships. */
  soon?: PlanId[];
}

/** The comparison table on the plans screen. */
export const FEATURE_ROWS: FeatureRow[] = [
  {
    label: 'AI engine',
    values: {
      free: 'Resigna Basic',
      pro: 'Claude Haiku + Sonnet',
      atlas: 'Claude incl. Opus deep runs',
    },
  },
  { label: 'Members', values: { free: 'Up to 3', pro: 'Unlimited', atlas: 'Unlimited' } },
  { label: 'Viewers', values: { free: 'Free', pro: 'Free', atlas: 'Free' } },
  { label: 'Active projects', values: { free: '3', pro: 'Unlimited', atlas: 'Unlimited' } },
  {
    label: 'Transcription',
    values: { free: '120 min a month', pro: 'Unlimited', atlas: 'Unlimited' },
  },
  {
    label: 'Integrations',
    values: {
      free: 'FigJam plugin, 1 meeting source',
      pro: 'FigJam/Figma two-way, Miro, Meet, Zoom, Teams',
      atlas: 'Pro, plus API and personal tokens',
    },
  },
  {
    label: 'Across studies',
    values: {
      free: 'Within one study',
      pro: 'Related evidence',
      atlas: 'Gaps, contradictions, knowledge search',
    },
  },
  {
    label: 'Team controls',
    values: {
      free: 'Roles',
      pro: 'Roles, comments',
      atlas: 'Retention rules, consent history, priority support',
    },
    soon: ['atlas'],
  },
];

/** Is a plan higher than another? */
export function planRank(plan: PlanId): number {
  return PLAN_ORDER.indexOf(plan);
}

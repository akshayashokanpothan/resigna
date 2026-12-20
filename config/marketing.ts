/**
 * Copy and plan data for the public marketing site (landing host).
 * Prices follow the pricing decision of 3 Dec 2026: India first, INR, GST included, per seat per
 * month, viewers free. Users only ever see the engine names Resigna Basic, Motif and Chorus.
 */
export const MARKETING_STEPS = [
  {
    n: '01',
    title: 'Plan',
    text: 'A study planner and interview guide, and sessions scheduled on Google Meet.',
  },
  {
    n: '02',
    title: 'Collect',
    text: 'Interviews, recordings, transcripts, notes and survey exports in one place.',
  },
  { n: '03', title: 'Organise', text: 'Group quotes into themes on a board you can inspect.' },
  {
    n: '04',
    title: 'Understand',
    text: 'Insights that show how sure they are and which quotes back them.',
  },
  { n: '05', title: 'Act', text: 'Personas, How Might We questions and FigJam sync.' },
] as const;

export const MARKETING_ENGINES = [
  {
    name: 'Resigna Basic',
    plan: 'Free',
    text: 'Rule-based and free. Finds topics that repeat across sources, gaps in your evidence and quotes that disagree.',
  },
  {
    name: 'Motif',
    plan: 'Pro',
    text: 'Drafts themes, insights and personas as suggestions you accept, edit or dismiss. Never changes your evidence.',
  },
  {
    name: 'Chorus',
    plan: 'Atlas',
    text: 'Deeper runs across studies, so patterns in one project can inform another.',
  },
] as const;

export const MARKETING_INTEGRATIONS = [
  'FigJam',
  'Google Meet',
  'Zoom',
  'Microsoft Teams',
  'Miro',
] as const;

export interface MarketingPlan {
  id: 'free' | 'pro' | 'atlas';
  name: string;
  price: string;
  unit: string;
  yearly?: string;
  blurb: string;
  cta: string;
  highlight?: boolean;
  features: string[];
}

export const MARKETING_PLANS: readonly MarketingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    price: '₹0',
    unit: 'for small teams',
    blurb: 'Everything you need to run a study end to end.',
    cta: 'Start free',
    features: [
      'Resigna Basic engine',
      'Up to 3 members and 3 active projects',
      '120 minutes of on-device transcription a month',
      'FigJam plugin and one meeting source',
      'Viewers are free',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '₹799',
    unit: 'per seat / month',
    yearly: 'Billed yearly: two months free',
    blurb: 'For researchers who work with AI drafts every week.',
    cta: 'Start 7-day trial',
    highlight: true,
    features: [
      'Everything in Free',
      'Motif engine with a monthly AI allowance',
      'Unlimited members, projects and transcription',
      'FigJam and Figma two-way sync, Miro, Meet, Zoom, Teams',
      'No card needed for the trial',
    ],
  },
  {
    id: 'atlas',
    name: 'Atlas',
    price: '₹1,499',
    unit: 'per seat / month',
    yearly: 'Billed yearly: two months free',
    blurb: 'For teams that build knowledge across many studies.',
    cta: 'Start 7-day trial',
    features: [
      'Everything in Pro',
      'Chorus engine with a larger AI allowance',
      'Cross-study knowledge',
      'API and personal tokens',
    ],
  },
];

export const MARKETING_FAQ = [
  {
    q: 'Does Resigna change what participants said?',
    a: 'No. Quotes keep their original words and their source. Themes and insights link back to them, so you can always open the evidence.',
  },
  {
    q: 'How is my data protected?',
    a: 'Your research is private to your workspace. Quotes keep their source, consent is tracked per participant, and audio is transcribed on your own device, so recordings are not uploaded for transcription.',
  },
  {
    q: 'What happens when the AI is unsure?',
    a: 'Suggestions are marked with their confidence and the reason, and nothing is saved until you accept it. Resigna Basic works without any paid AI.',
  },
  {
    q: 'Can I try Pro before paying?',
    a: 'Yes. Every person gets a 7-day Pro trial with no card.',
  },
  {
    q: 'Do viewers count as seats?',
    a: 'No. Viewers are free on every plan, so stakeholders can read the research without a licence.',
  },
  {
    q: 'How does billing work?',
    a: 'Plans are billed per seat, monthly or yearly, and yearly billing gives two months free. Taxes are shown at checkout.',
  },
] as const;

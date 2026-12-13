import type { WorkspacePlan } from './types';

interface Engine {
  name: string;
  planName: string;
  about: string;
}

/** Shown on every plan when a Beta engine is on (never on production). */
const BETA_ENGINES: Record<string, Omit<Engine, 'planName'>> = {
  sarvam: {
    name: 'Motif',
    about:
      'This Beta build runs AI on Motif, Resigna’s AI engine, to test the AI features. Only text that passes your consent rules is sent.',
  },
  claude: {
    name: 'Claude',
    about:
      'This Beta build runs AI on Claude, by Anthropic, to test the AI features. Only text that passes your consent rules is sent, and each run’s cost counts toward the monthly limit.',
  },
  openai: {
    name: 'OpenAI',
    about:
      'This Beta build runs AI on OpenAI to test the AI features. Only text that passes your consent rules is sent.',
  },
  gemini: {
    name: 'Gemini',
    about:
      'This Beta build runs AI on Google Gemini to test the AI features. Only text that passes your consent rules is sent.',
  },
};

const TEST_ENGINE = BETA_ENGINES[process.env.NEXT_PUBLIC_AI_BETA_ENGINE ?? ''] ?? null;

const PLAN_ENGINES: Record<WorkspacePlan, Engine> = {
  free: {
    name: 'Resigna Basic',
    planName: 'Free plan',
    about:
      'Resigna Basic finds quotes by the words people use for problems, needs, habits, workarounds and feelings, and groups them by shared words. It runs inside Resigna, sends nothing to an AI company and costs nothing. Its suggestions are simpler than Claude’s, so edit them freely.',
  },
  paid: {
    name: 'Motif',
    planName: 'Paid plan',
    about:
      'Motif, Resigna’s AI engine, reads the source and suggests what to keep. Only text that passes your consent rules is sent, and each run’s cost counts toward the monthly limit.',
  },
};

/** The engine each plan runs on, as shown in the app. */
export const AI_ENGINES: Record<WorkspacePlan, Engine> = TEST_ENGINE
  ? {
      free: { ...PLAN_ENGINES.free, ...TEST_ENGINE },
      paid: { ...PLAN_ENGINES.paid, ...TEST_ENGINE },
    }
  : PLAN_ENGINES;

/**
 * Engine names (Akshay, 5 Dec 2026): Free = Resigna Basic (word rules, not an AI model),
 * Pro = Motif, Atlas = Chorus. Early-access AI runs as Motif today. Chorus is for Atlas
 * (Phase 8d, when paid AI gets per-plan tiers); the names are labels, so the model
 * behind them can change without renaming.
 */
/** The engine a workspace runs on once its owner turned on early-access AI. */
export const EARLY_ACCESS_ENGINE: Engine = {
  name: 'Motif',
  planName: 'Early access',
  about:
    'Motif, Resigna’s AI engine, reads your sources to suggest quotes, observations and tags. Only text that passes your consent rules is sent to it. It is an early-access engine, so expect rough edges and edit suggestions freely.',
};

import type { WorkspacePlan } from './types';

interface Engine {
  name: string;
  planName: string;
  about: string;
}

/** Shown on every plan when the OpenRouter test engine is on (Beta builds only). */
const OPENROUTER_TEST_ENGINE: Omit<Engine, 'planName'> = {
  name: 'OpenRouter (test)',
  about:
    'This Beta build runs AI on free OpenRouter models (Gemma 4 and Nemotron 3) to test the AI features. Free models may log what is sent, so use made-up research data only.',
};

const testEngineOn = process.env.NEXT_PUBLIC_AI_TEST_ENGINE === 'openrouter';

const PLAN_ENGINES: Record<WorkspacePlan, Engine> = {
  free: {
    name: 'Resigna Basic',
    planName: 'Free plan',
    about:
      'Resigna Basic finds quotes by the words people use for problems, needs, habits, workarounds and feelings, and groups them by shared words. It runs inside Resigna, sends nothing to an AI company and costs nothing. Its suggestions are simpler than Claude’s, so edit them freely.',
  },
  paid: {
    name: 'Claude',
    planName: 'Paid plan',
    about:
      'Claude, by Anthropic, reads the source and suggests what to keep. Only text that passes your consent rules is sent, and each run’s cost counts toward the monthly limit.',
  },
};

/** The engine each plan runs on, as shown in the app. */
export const AI_ENGINES: Record<WorkspacePlan, Engine> = testEngineOn
  ? {
      free: { ...PLAN_ENGINES.free, ...OPENROUTER_TEST_ENGINE },
      paid: { ...PLAN_ENGINES.paid, ...OPENROUTER_TEST_ENGINE },
    }
  : PLAN_ENGINES;

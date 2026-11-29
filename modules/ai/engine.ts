import type { WorkspacePlan } from './types';

/** The engine each plan runs on, as shown in the app. */
export const AI_ENGINES: Record<WorkspacePlan, { name: string; planName: string; about: string }> =
  {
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

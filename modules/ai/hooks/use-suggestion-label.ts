'use client';

import { AI_ENGINES, EARLY_ACCESS_ENGINE } from '../engine';
import { useAIStatus } from './use-ai-status';

/**
 * What to call a suggestion, so rule-based ones aren't passed off as AI
 * (E2E issue #3). Resigna Basic matches words; it doesn't read the way an AI
 * model does, and researchers should know which they are looking at.
 */
export function useSuggestionLabel(): { label: string; short: string; ruleBased: boolean } {
  const status = useAIStatus();
  const engine = status.data?.earlyAccessAi
    ? EARLY_ACCESS_ENGINE
    : AI_ENGINES[status.data?.plan ?? 'free'];
  const ruleBased = engine.name === 'Resigna Basic';
  if (ruleBased) return { label: 'Resigna Basic', short: 'Basic', ruleBased };
  return status.data?.earlyAccessAi
    ? { label: engine.name, short: 'AI', ruleBased }
    : { label: 'AI suggestion', short: 'AI', ruleBased };
}

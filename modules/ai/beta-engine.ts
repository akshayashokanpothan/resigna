export type BetaEngine = 'sarvam' | 'openai' | 'gemini';

/** The key each beta engine needs. */
const KEY_VAR: Record<BetaEngine, string> = {
  sarvam: 'SARVAM_API_KEY',
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
};

/**
 * Which non-Claude engine is on, if any: AI_PROVIDER=sarvam|openai|gemini, its
 * API key, and not a Vercel production build. These engines are for Beta (BA)
 * only, so they never run on GA, whatever the env says. Claude stays the
 * production engine for paid workspaces. Shared by providers/index.ts (server)
 * and next.config.ts (the label in the app).
 */
export function betaEngineOf(env: Record<string, string | undefined>): BetaEngine | null {
  if (env.VERCEL_ENV === 'production') return null;
  const wanted = env.AI_PROVIDER?.trim().toLowerCase();
  if (wanted !== 'sarvam' && wanted !== 'openai' && wanted !== 'gemini') return null;
  return env[KEY_VAR[wanted]]?.trim() ? wanted : null;
}

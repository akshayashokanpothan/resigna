export type BetaEngine = 'sarvam' | 'openai' | 'gemini' | 'claude';

/** The key each beta engine needs. */
const KEY_VAR: Record<BetaEngine, string> = {
  sarvam: 'SARVAM_API_KEY',
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
  claude: 'ANTHROPIC_API_KEY',
};

/**
 * Which engine Beta is forced onto, if any: AI_PROVIDER=sarvam|openai|gemini|claude, its
 * API key, and not a Vercel production build. These engines are for Beta (BA)
 * only, so they never run on GA, whatever the env says. With claude, every
 * workspace on Beta runs on Claude whatever its plan; on GA Claude stays the
 * engine for paid workspaces. Shared by providers/index.ts (server)
 * and next.config.ts (the label in the app).
 */
export function betaEngineOf(env: Record<string, string | undefined>): BetaEngine | null {
  if (env.VERCEL_ENV === 'production') return null;
  const wanted = env.AI_PROVIDER?.trim().toLowerCase();
  if (wanted !== 'sarvam' && wanted !== 'openai' && wanted !== 'gemini' && wanted !== 'claude') {
    return null;
  }
  return env[KEY_VAR[wanted]]?.trim() ? wanted : null;
}

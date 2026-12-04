export type TestEngine = 'openrouter' | 'groq' | 'ollama';

/**
 * Which free test engine is on, if any: AI_PROVIDER=openrouter|groq|ollama, the
 * matching key (OPENROUTER_API_KEY / GROQ_API_KEY), and not a Vercel production
 * build. Free endpoints may log prompts, so they never run on GA, whatever the
 * env says. Shared by providers/index.ts (server) and next.config.ts (the label).
 */
export function testEngineOf(env: Record<string, string | undefined>): TestEngine | null {
  if (env.VERCEL_ENV === 'production') return null;
  // Ollama is your own computer: never on Vercel (any environment), no key needed.
  if (env.AI_PROVIDER?.trim().toLowerCase() === 'ollama') return env.VERCEL ? null : 'ollama';
  const wanted = env.AI_PROVIDER?.trim().toLowerCase();
  if (wanted === 'openrouter' && env.OPENROUTER_API_KEY?.trim()) return 'openrouter';
  if (wanted === 'groq' && env.GROQ_API_KEY?.trim()) return 'groq';
  return null;
}

export function isOpenRouterOn(env: Record<string, string | undefined>): boolean {
  return testEngineOf(env) === 'openrouter';
}

export function isGroqOn(env: Record<string, string | undefined>): boolean {
  return testEngineOf(env) === 'groq';
}

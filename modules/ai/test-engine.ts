export type TestEngine = 'openrouter' | 'groq' | 'ollama';

/**
 * Which free test engine is on, if any: AI_PROVIDER=openrouter|groq|ollama, the
 * matching key (OPENROUTER_API_KEY / GROQ_API_KEY), and not a Vercel production
 * build. Free endpoints may log prompts, so they never run on GA, whatever the
 * env says. Shared by providers/index.ts (server) and next.config.ts (the label).
 */
export function testEngineOf(env: Record<string, string | undefined>): TestEngine | null {
  if (env.VERCEL_ENV === 'production') return null;
  // Ollama is your own computer. Locally it needs nothing. On Vercel it is only
  // allowed on Preview (BA), through an https tunnel guarded by Cloudflare
  // Access service-token headers, so the model isn't open to the internet.
  if (env.AI_PROVIDER?.trim().toLowerCase() === 'ollama') {
    if (!env.VERCEL) return 'ollama';
    const guarded =
      env.VERCEL_ENV === 'preview' &&
      !!env.OLLAMA_BASE_URL?.trim().startsWith('https://') &&
      !!env.OLLAMA_ACCESS_CLIENT_ID?.trim() &&
      !!env.OLLAMA_ACCESS_CLIENT_SECRET?.trim();
    return guarded ? 'ollama' : null;
  }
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

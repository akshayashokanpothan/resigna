/**
 * Whether the OpenRouter test engine is on: AI_PROVIDER=openrouter, a key in
 * OPENROUTER_API_KEY, and not a Vercel production build. Free OpenRouter
 * endpoints may log prompts, so it never runs on GA, whatever the env says.
 * Shared by providers/index.ts (server) and next.config.ts (the app's label).
 */
export function isOpenRouterOn(env: Record<string, string | undefined>): boolean {
  return (
    env.AI_PROVIDER?.trim().toLowerCase() === 'openrouter' &&
    !!env.OPENROUTER_API_KEY?.trim() &&
    env.VERCEL_ENV !== 'production'
  );
}

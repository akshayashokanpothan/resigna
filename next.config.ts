import type { NextConfig } from 'next';
import { isOpenRouterOn } from './modules/ai/test-engine';

/** GA on Vercel production, Beta everywhere else (see shared/constants/release.ts). */
const releaseChannel =
  process.env.NEXT_PUBLIC_RELEASE_CHANNEL ??
  (process.env.VERCEL_ENV === 'production' ? 'ga' : 'beta');

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_RELEASE_CHANNEL: releaseChannel,
    // Lets the app label AI as the OpenRouter test engine (never on production).
    NEXT_PUBLIC_AI_TEST_ENGINE: isOpenRouterOn(process.env) ? 'openrouter' : '',
  },
};

export default nextConfig;

import type { NextConfig } from 'next';
import { betaEngineOf } from './modules/ai/beta-engine';

/** GA on Vercel production, Beta everywhere else (see shared/constants/release.ts). */
const releaseChannel =
  process.env.NEXT_PUBLIC_RELEASE_CHANNEL ??
  (process.env.VERCEL_ENV === 'production' ? 'ga' : 'beta');

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_RELEASE_CHANNEL: releaseChannel,
    // Lets the app label the Beta AI engine (never on production).
    NEXT_PUBLIC_AI_BETA_ENGINE: betaEngineOf(process.env) ?? '',
    // Shows the early-access AI switch in Settings only where the server has the engine's key.
    NEXT_PUBLIC_EARLY_ACCESS_AI: process.env.SARVAM_API_KEY?.trim() ? '1' : '',
  },
};

export default nextConfig;

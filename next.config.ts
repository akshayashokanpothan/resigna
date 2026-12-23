import type { NextConfig } from 'next';
import { betaEngineOf } from './modules/ai/beta-engine';

/** GA on Vercel production, Beta everywhere else (see shared/constants/release.ts). */
const releaseChannel =
  process.env.NEXT_PUBLIC_RELEASE_CHANNEL ??
  (process.env.VERCEL_ENV === 'production' ? 'ga' : 'beta');

const nextConfig: NextConfig = {
  // A tab left open across a release otherwise keeps old scripts that ask the new server for
  // pages that no longer match, and clicks silently do nothing until a refresh. With the
  // deployment id set, Next.js notices the mismatch and reloads the page for that navigation.
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
  env: {
    NEXT_PUBLIC_RELEASE_CHANNEL: releaseChannel,
    // Lets the app label the Beta AI engine (never on production).
    NEXT_PUBLIC_AI_BETA_ENGINE: betaEngineOf(process.env) ?? '',
  },
};

export default nextConfig;

import { z } from 'zod';

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  /** Landing page URL. Optional: when unset, there is no landing/app host split. */
  NEXT_PUBLIC_LANDING_URL: z.string().url().optional(),
  /** Admin panel host (e.g. https://admin.resigna.space). Optional: the panel is always also at /admin. */
  NEXT_PUBLIC_ADMIN_URL: z.string().url().optional(),
  /** Evidence design-system host (e.g. https://evidence.resigna.space). Optional: the site is always also at /design. */
  NEXT_PUBLIC_DESIGN_URL: z.string().url().optional(),
  /**
   * Social sign-in buttons to show, comma separated: google, azure (Microsoft), github.
   * List a provider only after it is switched on in Supabase → Authentication → Providers.
   * Unset = email sign-in only.
   */
  NEXT_PUBLIC_AUTH_PROVIDERS: z.string().optional(),
});

/**
 * Validated environment variables.
 * Import `env` instead of accessing `process.env` directly.
 * Throws at startup if any required variable is missing.
 */
function validateEnv() {
  const result = envSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    NEXT_PUBLIC_LANDING_URL: process.env.NEXT_PUBLIC_LANDING_URL || undefined,
    NEXT_PUBLIC_ADMIN_URL: process.env.NEXT_PUBLIC_ADMIN_URL || undefined,
    NEXT_PUBLIC_DESIGN_URL: process.env.NEXT_PUBLIC_DESIGN_URL || undefined,
    NEXT_PUBLIC_AUTH_PROVIDERS: process.env.NEXT_PUBLIC_AUTH_PROVIDERS || undefined,
  });

  if (!result.success) {
    const missing = result.error.issues.map((i) => i.message).join('\n  ');
    throw new Error(`\n[Resigna] Missing environment variables:\n  ${missing}\n`);
  }

  return result.data;
}

export const env = validateEnv();

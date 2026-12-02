import { NextResponse } from 'next/server';
import { signedIn, unauthorized } from '@/modules/integrations/meetings/http.server';
import { providerConfigured } from '@/modules/integrations/meetings/meetings.server';
import { MEETING_PROVIDERS } from '@/modules/integrations/meetings/providers';

/** GET: which meeting providers this server is set up for (their app keys are present). */
export async function GET() {
  const { userId } = await signedIn();
  if (!userId) return unauthorized();
  return NextResponse.json({
    providers: Object.fromEntries(MEETING_PROVIDERS.map((p) => [p, providerConfigured(p)])),
    dailyCheck: Boolean(process.env.SUPABASE_SECRET_KEY && process.env.CRON_SECRET),
  });
}

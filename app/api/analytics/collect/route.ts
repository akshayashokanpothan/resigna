import { NextResponse } from 'next/server';
import { z } from 'zod';
import { env } from '@/config/env';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isTrackedPath } from '@/shared/utils/analytics-path';

/**
 * POST /api/analytics/collect — usage events from the tracker (modules/analytics).
 * Accepts events only on Vercel production (GA). On beta, preview and local builds it answers 204
 * and stores nothing. Rows are written with the service role; no client can read them.
 * Website events need the visitor's consent flag; app events need a signed-in session and carry
 * the user id taken from that session (never from the request body).
 */
export const runtime = 'nodejs';

const MAX_BODY = 32 * 1024;
const PATH = z
  .string()
  .max(200)
  .regex(/^\/[A-Za-z0-9_\-./[\]]*(\?tab=[a-z-]{1,24})?$/);
const EVENT = z.object({
  k: z.enum(['pageview', 'click', 'rage_click', 'scroll', 'event']),
  p: PATH,
  el: z
    .string()
    .max(60)
    .regex(/^[\w\-.[\] :>]+$/)
    .optional(),
  x: z.number().int().min(0).max(100).optional(),
  y: z.number().int().min(0).max(100000).optional(),
  sc: z.number().int().min(0).max(100).optional(),
  n: z.string().max(60).optional(),
});
// Layout skeleton: [x%, y px, w%, h px, kind] per box. Positions only, never text.
const LAYOUT = z.object({
  p: PATH,
  boxes: z
    .array(
      z.tuple([
        z.number().int().min(0).max(100),
        z.number().int().min(0).max(20000),
        z.number().int().min(1).max(100),
        z.number().int().min(1).max(20000),
        z.number().int().min(0).max(4),
      ]),
    )
    .max(160),
});
const BODY = z
  .object({
    aid: z.string().min(8).max(40),
    sid: z.string().min(8).max(40),
    dev: z.enum(['desktop', 'tablet', 'mobile']),
    vw: z.number().int().min(100).max(10000),
    vh: z.number().int().min(100).max(10000),
    ref: z.string().max(100),
    consent: z.boolean(),
    events: z.array(EVENT).max(40),
    layout: LAYOUT.optional(),
  })
  .refine((b) => b.events.length > 0 || b.layout);

const done = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== 'production' || !hasAdminSupabase()) return done();
  if (/bot|crawl|spider|headless|preview/i.test(request.headers.get('user-agent') ?? '')) {
    return done();
  }

  const text = await request.text();
  if (text.length > MAX_BODY) return NextResponse.json({ error: 'Too large.' }, { status: 413 });
  let parsed: z.infer<typeof BODY>;
  try {
    parsed = BODY.parse(JSON.parse(text));
  } catch {
    return NextResponse.json({ error: 'Invalid events.' }, { status: 400 });
  }

  const host = (request.headers.get('host') ?? '').toLowerCase();
  const landingHost = env.NEXT_PUBLIC_LANDING_URL
    ? new URL(env.NEXT_PUBLIC_LANDING_URL).host.toLowerCase()
    : null;
  const surface = landingHost && host === landingHost ? 'website' : 'app';

  let userId: string | null = null;
  if (surface === 'website') {
    if (!parsed.consent) return done();
  } else {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.auth.getClaims();
    userId = (data?.claims?.sub as string | undefined) ?? null;
    if (!userId) return done(); // signed-out app pages (login, sign-up) are not tracked
  }

  const rows = parsed.events
    .filter((e) => isTrackedPath((e.p.split('?')[0] ?? '').replace(/\[id\]|\[token\]/g, 'x')))
    .map((e) => ({
      surface,
      anon_id: parsed.aid,
      session_id: parsed.sid,
      user_id: userId,
      kind: e.k,
      path: e.p,
      element: e.el ?? null,
      x_pct: e.x ?? null,
      y_px: e.y ?? null,
      vw: parsed.vw,
      vh: parsed.vh,
      scroll_pct: e.sc ?? null,
      device: parsed.dev,
      name: e.n ?? null,
      referrer: surface === 'website' ? parsed.ref || null : null,
    }));
  const db = createAdminSupabaseClient();

  const lay = parsed.layout;
  if (lay && isTrackedPath((lay.p.split('?')[0] ?? '').replace(/\[id\]|\[token\]/g, 'x'))) {
    // Keep the first skeleton for a day before replacing it, so the table stays small.
    const { data: old } = await db
      .from('analytics_layouts')
      .select('updated_at')
      .eq('surface', surface)
      .eq('path', lay.p)
      .eq('device', parsed.dev)
      .maybeSingle();
    if (!old || Date.now() - new Date(old.updated_at).getTime() > 24 * 3600 * 1000) {
      await db.from('analytics_layouts').upsert(
        {
          surface,
          path: lay.p,
          device: parsed.dev,
          vw: parsed.vw,
          vh: parsed.vh,
          boxes: lay.boxes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'surface,path,device' },
      );
    }
  }
  if (rows.length === 0) return done();

  const { error } = await db.from('analytics_events').insert(rows);
  if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  return done();
}

import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isTrackedPath } from '@/shared/utils/analytics-path';

/**
 * POST /api/analytics/screen — a platform admin saves a picture of the screen they are looking
 * at, to sit behind that page's heatmap in the admin panel. Admin only: the picture shows the
 * admin's own view, never other people's. Stored in a private bucket.
 */
export const runtime = 'nodejs';

const MAX_BYTES = 3 * 1024 * 1024;
const PATH = /^\/[A-Za-z0-9_\-./[\]]*(\?tab=[a-z-]{1,24})?$/;

export async function POST(request: Request) {
  if (!hasAdminSupabase()) return NextResponse.json({ error: 'Not available.' }, { status: 503 });
  const supabase = await createServerSupabaseClient();
  const { data: isAdmin } = await supabase.rpc('is_platform_admin');
  if (isAdmin !== true) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });

  const form = await request.formData();
  const file = form.get('file');
  const path = String(form.get('path') ?? '');
  const device = String(form.get('device') ?? '');
  const vw = Number(form.get('vw'));
  const vh = Number(form.get('vh'));
  const surface = form.get('surface') === 'website' ? 'website' : 'app';
  if (
    !(file instanceof Blob) ||
    file.size === 0 ||
    file.size > MAX_BYTES ||
    file.type !== 'image/png' ||
    !PATH.test(path) ||
    !isTrackedPath((path.split('?')[0] ?? '').replace(/\[id\]|\[token\]/g, 'x')) ||
    !['desktop', 'tablet', 'mobile'].includes(device) ||
    !Number.isInteger(vw) ||
    !Number.isInteger(vh) ||
    vw < 200 ||
    vh < 200
  ) {
    return NextResponse.json({ error: 'Invalid screen.' }, { status: 400 });
  }

  const db = createAdminSupabaseClient();
  const storagePath = `${surface}/${device}/${createHash('sha256').update(path).digest('hex').slice(0, 32)}.png`;
  const up = await db.storage
    .from('analytics-screens')
    .upload(storagePath, Buffer.from(await file.arrayBuffer()), {
      contentType: 'image/png',
      upsert: true,
    });
  if (up.error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  const { error } = await db.from('analytics_screens').upsert(
    {
      surface,
      path,
      device,
      vw,
      vh,
      storage_path: storagePath,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'surface,path,device' },
  );
  if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

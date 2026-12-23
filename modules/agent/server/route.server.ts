import 'server-only';
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logger } from '@/shared/logger';
import { RunError } from './db.server';

/** Signs the caller in, runs the handler and turns errors into plain answers. */
export async function agentRoute<T>(
  what: string,
  work: (supabase: SupabaseClient, userId: string) => Promise<T>,
): Promise<NextResponse> {
  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  try {
    return NextResponse.json(await work(supabase, userId), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    if (e instanceof RunError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: 'That request was not complete.' }, { status: 400 });
    }
    logger.error(`R-Agent: ${what} failed`, e);
    return NextResponse.json(
      { error: 'Something went wrong. Nothing was lost: try again.' },
      { status: 500 },
    );
  }
}

/** A run id from the address, or 404: anything else never reaches the database. */
export function runIdOf(value: string): string {
  const id = z.string().uuid().safeParse(value);
  if (!id.success) throw new RunError('Run not found.', 404);
  return id.data;
}

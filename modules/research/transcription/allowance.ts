import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Free-plan transcription allowance (migration 0014). The server counts the
 * minutes and refuses a recording that would go over; these helpers read and
 * record it, and work out what to tell the person before they start.
 */

export interface TranscriptionAllowance {
  plan: 'free' | 'paid';
  usedMinutes: number;
  /** Null on the paid plan: no limit. */
  limitMinutes: number | null;
}

type Row = { plan: string; used_minutes: number; limit_minutes: number | null };

const toAllowance = (data: unknown): TranscriptionAllowance => {
  const row = (Array.isArray(data) ? data[0] : data) as Row | undefined;
  if (!row) throw new Error('no allowance returned');
  return {
    plan: row.plan === 'paid' ? 'paid' : 'free',
    usedMinutes: Number(row.used_minutes ?? 0),
    limitMinutes: row.limit_minutes === null ? null : Number(row.limit_minutes),
  };
};

/** Raised when the server refuses a recording that would go over the free minutes. */
export class TranscriptionLimitError extends Error {
  constructor() {
    super('transcription_limit');
    this.name = 'TranscriptionLimitError';
  }
}

export async function loadTranscriptionAllowance(
  supabase: SupabaseClient,
  projectId: string,
): Promise<TranscriptionAllowance> {
  const { data, error } = await supabase.rpc('transcription_allowance', {
    p_project_id: projectId,
  });
  if (error) throw new Error(`could not load transcription minutes: ${error.message}`);
  return toAllowance(data);
}

export async function recordTranscription(
  supabase: SupabaseClient,
  projectId: string,
  seconds: number,
): Promise<TranscriptionAllowance> {
  const { data, error } = await supabase.rpc('record_transcription', {
    p_project_id: projectId,
    p_seconds: seconds,
  });
  if (error) {
    if (error.message.includes('transcription_limit')) throw new TranscriptionLimitError();
    throw new Error(`could not record transcription minutes: ${error.message}`);
  }
  return toAllowance(data);
}

/** Minutes a recording counts for: whole minutes, rounded up, at least one. */
export const billableMinutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

export const minutesLeft = (a: TranscriptionAllowance) =>
  a.limitMinutes === null ? null : Math.max(0, a.limitMinutes - a.usedMinutes);

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The 1st of next month (UTC, as the server counts), e.g. "1 January". */
export function resetDate(now = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** Null when the recording fits; otherwise why it can't be transcribed. */
export function overLimitMessage(a: TranscriptionAllowance, seconds: number, now = new Date()) {
  const left = minutesLeft(a);
  if (left === null) return null;
  const needed = billableMinutes(seconds);
  if (needed <= left) return null;
  const start =
    left === 0
      ? `Your workspace has used its ${a.limitMinutes} free transcription minutes this month.`
      : `This recording is ${plural(needed, 'minute')}, and your workspace has ${plural(left, 'minute')} of its ${a.limitMinutes} free minutes left this month.`;
  return `${start} The free minutes reset on ${resetDate(now)}. The paid plan has no limit.`;
}

/** The line shown above the transcriber. */
export function allowanceSummary(a: TranscriptionAllowance, now = new Date()) {
  const left = minutesLeft(a);
  if (left === null) return 'Paid plan: no limit on transcription minutes.';
  return `Free plan: ${left} of ${a.limitMinutes} transcription minutes left this month. Resets on ${resetDate(now)}.`;
}

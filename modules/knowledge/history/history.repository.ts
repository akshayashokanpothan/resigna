import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { DEFAULT_KEEP_DAYS } from './history.domain';
import type {
  CheckpointDiff,
  CheckpointKind,
  CheckpointReason,
  EvidenceCheckpoint,
} from './history.types';

type Row = Record<string, unknown>;

// The snapshot itself stays in the database: the list never downloads it.
const COLUMNS =
  'id, source_id, kind, reason, label, quote_count, accepted_count, created_at, created_by';

function mapCheckpoint(r: Row): EvidenceCheckpoint {
  return {
    id: r['id'] as string,
    sourceId: r['source_id'] as string,
    kind: r['kind'] as CheckpointKind,
    reason: r['reason'] as CheckpointReason,
    label: (r['label'] as string | null) ?? null,
    quoteCount: r['quote_count'] as number,
    acceptedCount: r['accepted_count'] as number,
    createdAt: r['created_at'] as string,
    createdBy: (r['created_by'] as string | null) ?? null,
  };
}

function fail(code: ErrorCode, error: { message: string }): never {
  throw new AppError({ code, message: error.message, cause: error });
}

/** Reads and writes version history of a source's evidence. Row-level security scopes every call. */
export class SupabaseHistoryRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async list(sourceId: string): Promise<EvidenceCheckpoint[]> {
    const { data, error } = await this.supabase
      .from('evidence_checkpoints')
      .select(COLUMNS)
      .eq('source_id', sourceId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map(mapCheckpoint);
  }

  /** Saves a checkpoint. Auto saves are skipped (null) when nothing changed or one was saved recently. */
  async save(
    sourceId: string,
    kind: CheckpointKind,
    reason: CheckpointReason,
    label?: string,
  ): Promise<string | null> {
    const { data, error } = await this.supabase.rpc('save_evidence_checkpoint', {
      p_source_id: sourceId,
      p_kind: kind,
      p_reason: reason,
      p_label: label ?? null,
      p_keep_days: DEFAULT_KEEP_DAYS,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return (data as string | null) ?? null;
  }

  async rename(id: string, label: string): Promise<void> {
    const { error } = await this.supabase
      .from('evidence_checkpoints')
      .update({ label })
      .eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.supabase.from('evidence_checkpoints').delete().eq('id', id);
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  async diff(id: string): Promise<CheckpointDiff> {
    const { data, error } = await this.supabase.rpc('evidence_checkpoint_diff', {
      p_checkpoint_id: id,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return data as CheckpointDiff;
  }

  /** Restores the source's evidence to the checkpoint (a safety checkpoint is saved first). */
  async restore(id: string): Promise<CheckpointDiff & { safetyCheckpointId: string | null }> {
    const { data, error } = await this.supabase.rpc('restore_evidence_checkpoint', {
      p_checkpoint_id: id,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return data as CheckpointDiff & { safetyCheckpointId: string | null };
  }
}

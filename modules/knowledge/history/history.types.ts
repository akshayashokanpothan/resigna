/** Version history of a source's evidence (migration 0044). */

export type CheckpointKind = 'auto' | 'named' | 'safety';
export type CheckpointReason =
  'daily' | 'before_ai' | 'before_delete' | 'before_restore' | 'manual';

export interface EvidenceCheckpoint {
  id: string;
  sourceId: string;
  kind: CheckpointKind;
  reason: CheckpointReason;
  label: string | null;
  quoteCount: number;
  acceptedCount: number;
  createdAt: string;
  createdBy: string | null;
}

export interface CheckpointDiffItem {
  op: 'restored' | 'removed' | 'changed';
  id: string;
  content: string;
  from?: string;
  to?: string;
}

/** What restoring a checkpoint would do, worked out in the database before anyone confirms. */
export interface CheckpointDiff {
  checkpointId: string;
  /** Quotes that come back (deleted since). */
  restored: number;
  /** Quotes added since, which would be removed. */
  removed: number;
  /** Quotes whose accept/reject choice goes back. */
  statusChanged: number;
  linksRestored: number;
  linksRemoved: number;
  items: CheckpointDiffItem[];
  /** Themes that lose accepted quotes. */
  themes: { id: string; name: string; lose: number }[];
  /** Accepted insights whose only accepted support is among the removed quotes. */
  insightsAtRisk: { id: string; statement: string }[];
}

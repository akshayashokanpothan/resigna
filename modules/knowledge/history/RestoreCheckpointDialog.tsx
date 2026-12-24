'use client';

import { formatIST, istTime, IST_LABEL } from '@/shared/utils/ist';
import { Dialog } from '@/shared/components/Dialog';
import { Button } from '@/shared/components/Button';
import { Skeleton } from '@/shared/components/Skeleton';
import { Badge } from '@/shared/components/Badge';
import { checkpointTitle, impactLines, isEmptyDiff, plural } from './history.domain';
import { useCheckpointDiff, useRestoreCheckpoint } from './use-history';
import type { CheckpointDiffItem, EvidenceCheckpoint } from './history.types';

interface RestoreCheckpointDialogProps {
  projectId: string;
  checkpoint: EvidenceCheckpoint | null;
  onClose: () => void;
}

const MARK: Record<CheckpointDiffItem['op'], { sign: string; tone: string; label: string }> = {
  restored: { sign: '+', tone: 'text-success-text', label: 'comes back' },
  removed: { sign: '−', tone: 'text-danger-text', label: 'removed' },
  changed: { sign: '~', tone: 'text-warning-text', label: 'choice returns' },
};

function Stat({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div className="flex-1 rounded-card border border-border bg-layer p-3">
      <div className={`text-xl font-semibold ${tone}`}>{value}</div>
      <div className="type-caption text-fg-secondary">{label}</div>
    </div>
  );
}

/** What restoring a checkpoint would change, before anyone confirms. */
export function RestoreCheckpointDialog({
  projectId,
  checkpoint,
  onClose,
}: RestoreCheckpointDialogProps) {
  const diff = useCheckpointDiff(projectId, checkpoint?.id ?? null);
  const restore = useRestoreCheckpoint(projectId);
  const d = diff.data;
  const when = checkpoint
    ? `${formatIST(checkpoint.createdAt, { weekday: 'short', day: 'numeric', month: 'short' }, 'en-US')}, ${istTime(checkpoint.createdAt)} ${IST_LABEL}`
    : '';

  return (
    <Dialog
      open={!!checkpoint}
      onClose={onClose}
      size="lg"
      title={checkpoint ? `Restore “${checkpointTitle(checkpoint)}”?` : 'Restore'}
      description={checkpoint ? `This source as it was on ${when}.` : undefined}
    >
      <div className="flex flex-col gap-4" data-testid="restore-dialog">
        {diff.isLoading && <Skeleton className="h-40 w-full rounded-card" />}
        {diff.isError && (
          <p className="type-body text-danger-text">Could not compare with this version.</p>
        )}
        {d && isEmptyDiff(d) && (
          <p className="type-body text-fg-secondary">
            This source already matches that version. Nothing would change.
          </p>
        )}
        {d && !isEmptyDiff(d) && (
          <>
            <div className="flex gap-2">
              <Stat value={`+${d.restored}`} label="quotes come back" tone="text-success-text" />
              <Stat
                value={`~${d.statusChanged}`}
                label="accept or reject choices return"
                tone="text-warning-text"
              />
              <Stat
                value={`−${d.removed}`}
                label="quotes added since are removed"
                tone="text-danger-text"
              />
            </div>
            {d.items.length > 0 && (
              <ul
                className="max-h-56 divide-y divide-border overflow-y-auto rounded-card border border-border"
                aria-label="Changes"
              >
                {d.items.map((item) => {
                  const mark = MARK[item.op];
                  return (
                    <li key={`${item.op}-${item.id}`} className="flex items-center gap-3 px-3 py-2">
                      <span className={`w-3 font-semibold ${mark.tone}`} aria-hidden>
                        {mark.sign}
                      </span>
                      <span className="min-w-0 flex-1 truncate type-body text-fg">
                        “{item.content}”
                      </span>
                      <Badge
                        tone={
                          item.op === 'restored'
                            ? 'success'
                            : item.op === 'removed'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {item.op === 'changed' ? `${item.from} → ${item.to}` : mark.label}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-col gap-1.5 rounded-card border border-border bg-layer p-3">
              <span className="type-label text-fg">What else it touches</span>
              {impactLines(d).map((line) => (
                <p key={line} className="type-caption text-fg-secondary">
                  {line}
                </p>
              ))}
              {d.linksRemoved + d.linksRestored > 0 && (
                <p className="type-caption text-fg-secondary">
                  {plural(d.linksRestored, 'link')} back, {plural(d.linksRemoved, 'link')} made
                  since removed.
                </p>
              )}
              <p className="type-caption text-fg-secondary">
                Themes and insights are kept. Published findings pages and share links don’t change
                until you republish. Quotes from people who withdrew consent never come back.
              </p>
            </div>
            <p className="type-caption text-success-text">
              Today’s state is saved as a safety version first, so you can undo this restore.
            </p>
          </>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="type-caption text-fg-secondary">Other sources are not touched.</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!d || isEmptyDiff(d)}
              isLoading={restore.isPending}
              onClick={() => checkpoint && restore.mutate(checkpoint.id, { onSuccess: onClose })}
              data-testid="confirm-restore"
            >
              Restore this source
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

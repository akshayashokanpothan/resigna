'use client';

import { useState } from 'react';
import { History, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Input } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { cn } from '@/shared/utils/cn';
import {
  checkpointSummary,
  checkpointTitle,
  DEFAULT_KEEP_DAYS,
  groupByDay,
  kindLabel,
} from './history.domain';
import {
  useCheckpoints,
  useDeleteCheckpoint,
  useRenameCheckpoint,
  useSaveVersion,
} from './use-history';
import { RestoreCheckpointDialog } from './RestoreCheckpointDialog';
import type { EvidenceCheckpoint } from './history.types';

interface HistoryPanelProps {
  projectId: string;
  sourceId: string;
  currentQuoteCount: number;
  readOnly: boolean;
}

const time = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** A source's saved copies of its evidence, with compare and restore. */
export function HistoryPanel({
  projectId,
  sourceId,
  currentQuoteCount,
  readOnly,
}: HistoryPanelProps) {
  const list = useCheckpoints(projectId, sourceId);
  const save = useSaveVersion(projectId, sourceId);
  const rename = useRenameCheckpoint(projectId, sourceId);
  const remove = useDeleteCheckpoint(projectId, sourceId);
  const [selected, setSelected] = useState<string | null>(null);
  const [restoring, setRestoring] = useState<EvidenceCheckpoint | null>(null);
  const [naming, setNaming] = useState<{ id: string | null; label: string } | null>(null);

  const checkpoints = list.data ?? [];
  const groups = groupByDay(checkpoints);

  return (
    <div className="flex flex-col gap-3" data-testid="history-panel">
      <div className="flex items-start justify-between gap-2">
        <p className="type-caption text-fg-secondary">
          Saved copies of this source’s quotes, accept and reject choices and links. Auto
          checkpoints are kept {DEFAULT_KEEP_DAYS} days; named versions until you delete them.
        </p>
        {!readOnly && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setNaming({ id: null, label: '' })}
            data-testid="save-version"
          >
            Save version…
          </Button>
        )}
      </div>

      <div className="rounded-card border border-border bg-layer p-3">
        <div className="flex items-center gap-2">
          <span className="type-label text-fg">Now</span>
          <Badge>current</Badge>
        </div>
        <p className="mt-0.5 type-caption text-fg-secondary">
          {currentQuoteCount} {currentQuoteCount === 1 ? 'quote' : 'quotes'}
        </p>
      </div>

      {list.isLoading && <Skeleton className="h-20 w-full rounded-card" />}
      {list.isError && <p className="type-caption text-danger-text">Could not load the history.</p>}
      {!list.isLoading && !list.isError && checkpoints.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <History className="size-5 text-fg-secondary" aria-hidden />
          <p className="type-caption text-fg-secondary">
            No checkpoints yet. One is saved automatically on your first edit each day and before AI
            extraction.
          </p>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="flex flex-col gap-2">
          <h3 className="type-caption uppercase tracking-wide text-fg-secondary">{group.label}</h3>
          {group.items.map((cp) => {
            const open = selected === cp.id;
            return (
              <div
                key={cp.id}
                data-testid="checkpoint"
                className={cn(
                  'rounded-card border p-3',
                  open ? 'border-accent-border bg-accent-subtle' : 'border-border bg-layer',
                )}
              >
                <button
                  type="button"
                  className="w-full text-left"
                  aria-expanded={open}
                  onClick={() => setSelected(open ? null : cp.id)}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="type-label text-fg">{checkpointTitle(cp)}</span>
                    <Badge tone={cp.kind === 'named' ? 'accent' : 'neutral'}>
                      {kindLabel(cp.kind)}
                    </Badge>
                  </span>
                  <span className="mt-0.5 block type-caption text-fg-secondary">
                    {time(cp.createdAt)} · {checkpointSummary(cp)}
                  </span>
                </button>
                {open && !readOnly && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => setRestoring(cp)}
                      data-testid="compare-restore"
                    >
                      Compare &amp; restore
                    </Button>
                    {cp.kind === 'named' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        leadingIcon={Pencil}
                        onClick={() => setNaming({ id: cp.id, label: cp.label ?? '' })}
                      >
                        Rename
                      </Button>
                    )}
                    {cp.kind === 'named' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        leadingIcon={Trash2}
                        isLoading={remove.isPending}
                        onClick={() => remove.mutate(cp.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}

      <RestoreCheckpointDialog
        projectId={projectId}
        checkpoint={restoring}
        onClose={() => setRestoring(null)}
      />

      <Dialog
        open={!!naming}
        onClose={() => setNaming(null)}
        title={naming?.id ? 'Rename version' : 'Save a version'}
        description="A named version stays until you delete it."
        size="sm"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!naming || !naming.label.trim()) return;
            const label = naming.label.trim();
            const done = () => setNaming(null);
            if (naming.id) rename.mutate({ id: naming.id, label }, { onSuccess: done });
            else save.mutate(label, { onSuccess: done });
          }}
        >
          <Input
            aria-label="Version name"
            placeholder="For example: Before cleanup"
            maxLength={120}
            value={naming?.label ?? ''}
            onChange={(e) => setNaming((n) => (n ? { ...n, label: e.target.value } : n))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNaming(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!naming?.label.trim()}
              isLoading={save.isPending || rename.isPending}
            >
              Save
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

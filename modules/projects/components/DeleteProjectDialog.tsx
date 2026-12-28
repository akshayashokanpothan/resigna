'use client';

import { useId, useState } from 'react';
import { Trash2 } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { useProjectDeleteSummary } from '../hooks/use-projects';
import { useTrashProject } from '../mutations/projects.mutations';
import {
  deletePhraseMatches,
  projectDeletePhrase,
  summaryLines,
} from '../domain/project-delete.domain';
import type { Project } from '../types/project.types';

interface DeleteProjectDialogProps {
  project: Project;
  open: boolean;
  onClose: () => void;
  /** Called once the project is in the trash. */
  onDeleted?: () => void;
}

/**
 * Moves an archived project to the trash. The person types "Delete <Project Name>"
 * (shown above the box; paste is fine). Delete stays disabled, and Enter does nothing,
 * until the phrase matches. The server checks the phrase and the role again.
 */
export function DeleteProjectDialog({
  project,
  open,
  onClose,
  onDeleted,
}: DeleteProjectDialogProps) {
  const [typed, setTyped] = useState('');
  const phraseId = useId();
  const summary = useProjectDeleteSummary(project.id, open);
  const trash = useTrashProject();

  const phrase = projectDeletePhrase(project.name);
  const matches = deletePhraseMatches(typed, project.name);
  const data = summary.data;
  const allowed = !!data && data.canDelete && data.isArchived;
  const canSubmit = allowed && matches && !trash.isPending;
  const lines = data ? summaryLines(data) : [];

  // Clear the box on the way out, so it starts empty next time.
  const close = () => {
    if (trash.isPending) return;
    setTyped('');
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    try {
      await trash.mutateAsync({ id: project.id, confirmation: typed });
      setTyped('');
      onDeleted?.();
    } catch {
      // The mutation shows the reason.
    }
  };

  return (
    <Dialog open={open} onClose={close} title="Delete project" size="md">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {summary.isLoading ? (
          <div role="status" aria-live="polite" className="flex flex-col gap-2">
            <span className="sr-only">Checking what this project holds</span>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : summary.isError || !data ? (
          <Notification tone="danger" title="Could not load this project">
            Close this window and try again.
          </Notification>
        ) : !data.isArchived ? (
          <Notification tone="warning" title="Archive the project first">
            Only archived projects can be deleted. Archive it, then delete it from the archived
            project.
          </Notification>
        ) : !data.canDelete ? (
          <Notification tone="warning" title="Only owners and admins can delete projects">
            Ask a workspace owner or admin to delete it.
          </Notification>
        ) : (
          <>
            <div className="flex flex-col gap-2 type-body-sm text-fg-secondary">
              <p>
                <span className="font-medium text-fg">{project.name}</span> moves to the trash and
                is hidden from everyone at once. Workspace owners and admins can restore it for{' '}
                {data.trashDays} days. After that it is removed for good, with everything in it:
              </p>
              {lines.length > 0 ? (
                <ul
                  aria-label="What will be removed"
                  className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-control border border-border bg-surface px-3 py-2 text-fg"
                >
                  {lines.map((line) => (
                    <li key={line} className="flex items-center gap-2">
                      <span aria-hidden="true" className="size-1 rounded-full bg-danger" />
                      {line}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-control border border-border bg-surface px-3 py-2 text-fg">
                  This project has no research in it yet.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <p id={phraseId} className="type-body-sm text-fg-secondary">
                To confirm, type{' '}
                <span className="select-all rounded-xs bg-layer-hover px-1.5 py-0.5 font-mono text-[13px] text-fg">
                  {phrase}
                </span>
              </p>
              <Field label="Confirmation" hideLabel>
                <Input
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  aria-describedby={phraseId}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={trash.isPending}
                />
              </Field>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={trash.isPending}>
            Cancel
          </Button>
          {allowed && (
            <Button
              type="submit"
              variant="danger"
              leadingIcon={Trash2}
              disabled={!matches}
              isLoading={trash.isPending}
              loadingText="Deleting…"
            >
              Delete project
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

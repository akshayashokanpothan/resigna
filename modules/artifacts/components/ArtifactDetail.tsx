'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  FileText,
  History,
  Image as ImageIcon,
  Link2,
  Pencil,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { useInsights, useOpportunities } from '@/modules/knowledge';
import { useProject } from '@/modules/projects';
import { PageActions } from '@/modules/shell';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { IconButton } from '@/shared/components/IconButton';
import { Menu, type MenuItem } from '@/shared/components/Menu';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { formatRelativeDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { ARTIFACT_TYPE_LABELS, flaggedLines } from '../domain/artifact.domain';
import { download, exportFileName, toMarkdown } from '../domain/export';
import { templateOf } from '../domain/templates';
import { useArtifact, useArtifactActions, useArtifactVersion } from '../hooks/use-artifacts';
import type { ArtifactDoc, ArtifactVersionSummary } from '../types/artifacts.types';
import { ArtifactEditor } from './ArtifactEditor';
import { ArtifactView } from './ArtifactView';
import { ShareDialog } from './ShareDialog';

interface ArtifactDetailProps {
  projectId: string;
  artifactId: string;
  participantLabels: Map<string, string>;
}

function versionNote(v: ArtifactVersionSummary): string {
  if (v.restoredFrom) return `Restored version ${v.restoredFrom}`;
  if (v.origin === 'ai') return 'Saved from an AI draft';
  if (v.origin === 'import') return 'Imported';
  return 'Edited';
}

/**
 * One persona (Phase 6b): read it with every citation, edit it (a save is a
 * new version), look back at any version and restore it (a restore is a new
 * version too; history is never rewritten). Lines whose citations no longer
 * hold are flagged.
 */
export function ArtifactDetail({ projectId, artifactId, participantLabels }: ArtifactDetailProps) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { data: project } = useProject(projectId);
  const artifact = useArtifact(projectId, artifactId);
  const insights = useInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const actions = useArtifactActions(projectId, user?.id);
  const [viewing, setViewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<ArtifactDoc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);

  const a = artifact.data;
  const currentId = a?.currentVersionId ?? null;
  const shownId = viewing ?? currentId;
  const version = useArtifactVersion(projectId, shownId);

  if (artifact.isLoading) {
    return (
      <div className="px-6 py-6" role="status" aria-live="polite">
        <span className="sr-only">Loading</span>
        <Skeleton className="mb-3 h-7 w-64" />
        <Skeleton className="mb-8 h-4 w-96" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }
  if (artifact.isError) return <NetworkError onRetry={() => artifact.refetch()} />;
  if (!a || a.projectId !== projectId) {
    return (
      <NotFound
        resource="Artifact"
        action={
          <Link
            href={ROUTES.project(projectId, 'artifacts')}
            className={buttonVariants({ variant: 'secondary' })}
          >
            Back to artifacts
          </Link>
        }
      />
    );
  }

  const readOnly = project?.status === 'archived';
  const word = templateOf(a.type).label.toLowerCase();
  const isOld = !!viewing && viewing !== currentId;
  const shown = a.versions.find((v) => v.id === shownId);
  const doc = version.data?.doc;
  const flags = doc ? flaggedLines(doc) : 0;
  const accepted = (insights.data ?? []).filter((i) => i.validationStatus === 'accepted');

  const exportItems: MenuItem[] = [
    {
      id: 'markdown',
      label: 'Markdown (.md)',
      icon: FileText,
      disabled: !doc,
      onSelect: () => doc && download(exportFileName(doc, 'md'), toMarkdown(doc)),
    },
    {
      id: 'pdf',
      label: 'PDF (print)',
      icon: Printer,
      disabled: isOld,
      onSelect: () => window.open(ROUTES.artifactPrint(projectId, artifactId), '_blank'),
    },
    ...(a.type === 'persona' || a.type === 'journey_map'
      ? [
          {
            id: 'png',
            label: 'Image (.png)',
            icon: ImageIcon,
            disabled: !doc,
            onSelect: async () => {
              const node = document.querySelector<HTMLElement>('[data-export="artifact"]');
              if (!node || !doc) return;
              try {
                const { toPng } = await import('html-to-image');
                const bg = getComputedStyle(document.body).getPropertyValue('--color-canvas');
                const png = await toPng(node, {
                  pixelRatio: 2,
                  backgroundColor: bg.trim() || '#0b0d12',
                  style: { padding: '24px' },
                  width: node.scrollWidth + 48,
                  height: node.scrollHeight + 48,
                });
                download(exportFileName(doc, 'png'), png);
              } catch (e) {
                toast.error('Could not make the image. Please try again.', e as Error);
              }
            },
          } satisfies MenuItem,
        ]
      : []),
  ];

  return (
    <div className="flex min-h-full flex-col">
      <PageActions>
        {!editing && (
          <Menu
            label={`Export ${word}`}
            align="end"
            items={exportItems}
            trigger={(props) => (
              <IconButton {...props} icon={Download} label={`Export ${word}`} size="sm" />
            )}
          />
        )}
        {!readOnly && !editing && (
          <>
            <IconButton
              icon={Link2}
              label={`Share ${word}`}
              size="sm"
              onClick={() => setSharing(true)}
            />
            <IconButton
              icon={Pencil}
              label={`Edit ${word}`}
              size="sm"
              disabled={!doc || isOld}
              onClick={() => doc && setEditing(structuredClone(doc))}
            />
            <IconButton
              icon={Trash2}
              label={`Delete ${word}`}
              size="sm"
              onClick={() => setDeleting(true)}
            />
          </>
        )}
      </PageActions>

      <div className="flex flex-col gap-2 border-b border-border px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{ARTIFACT_TYPE_LABELS[a.type]}</Badge>
          {shown && <Badge tone={isOld ? 'warning' : 'accent'}>Version {shown.version}</Badge>}
          {flags > 0 && !editing && (
            <Badge tone="warning">
              {flags} {flags === 1 ? 'line needs' : 'lines need'} a look
            </Badge>
          )}
        </div>
        <h1 className="type-heading-md text-fg">{a.title}</h1>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {isOld && shown && (
            <Notification
              tone="info"
              title={`You're looking at version ${shown.version}`}
              action={
                !readOnly && doc ? (
                  <Button
                    size="sm"
                    leadingIcon={RotateCcw}
                    isLoading={actions.restore.isPending}
                    loadingText="Restoring…"
                    onClick={async () => {
                      try {
                        await actions.restore.mutateAsync({
                          artifactId,
                          doc,
                          version: shown.version,
                        });
                        setViewing(null);
                      } catch {
                        // The mutation shows the error.
                      }
                    }}
                  >
                    Restore this version
                  </Button>
                ) : undefined
              }
            >
              Restoring saves it as a new version. Every version stays in the history.
            </Notification>
          )}
          {flags > 0 && !editing && !isOld && (
            <Notification tone="warning" title="Some lines need a look">
              They cite nothing, or what they cite was deleted, dismissed, or hidden because a
              participant withdrew consent. Edit the {word} to cite something else or remove the
              line.
            </Notification>
          )}

          {editing ? (
            <>
              <ArtifactEditor
                projectId={projectId}
                value={editing}
                onChange={setEditing}
                insights={accepted}
                opportunities={(opportunities.data ?? []).filter(
                  (o) => o.validationStatus === 'accepted',
                )}
                participantLabels={participantLabels}
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  disabled={actions.save.isPending}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
                <Button
                  isLoading={actions.save.isPending}
                  loadingText="Saving…"
                  onClick={async () => {
                    try {
                      await actions.save.mutateAsync({ artifactId, doc: editing });
                      setEditing(null);
                      setViewing(null);
                    } catch {
                      // The mutation shows the error.
                    }
                  }}
                >
                  Save as new version
                </Button>
              </div>
            </>
          ) : version.isLoading || !doc ? (
            version.isError ? (
              <NetworkError onRetry={() => version.refetch()} />
            ) : (
              <Skeleton className="h-96 w-full rounded-card" />
            )
          ) : (
            <ArtifactView projectId={projectId} doc={doc} showName={false} />
          )}
        </div>

        <aside
          aria-label="Version history"
          className="flex w-full shrink-0 flex-col gap-2 rounded-card border border-border bg-surface-raised p-3 lg:w-64"
        >
          <h2 className="flex items-center gap-1.5 type-label text-fg">
            <History size={14} aria-hidden="true" />
            Versions
          </h2>
          <ol role="list" aria-label="Versions" className="flex flex-col gap-1">
            {a.versions.map((v) => {
              const selected = v.id === shownId;
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    disabled={!!editing}
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => setViewing(v.id === currentId ? null : v.id)}
                    className={cn(
                      'flex w-full flex-col items-start rounded-sm px-2 py-1.5 text-left transition-colors focus-ring disabled:opacity-60',
                      selected ? 'bg-accent-subtle' : 'hover:bg-layer-hover',
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
                      Version {v.version}
                      {v.id === currentId && <Badge tone="accent">Current</Badge>}
                    </span>
                    <span className="type-caption text-fg-secondary">
                      {versionNote(v)} · {formatRelativeDate(v.createdAt)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>

      <ShareDialog
        open={sharing}
        onClose={() => setSharing(false)}
        projectId={projectId}
        artifactId={artifactId}
        userId={user?.id}
        word={word}
      />

      <ConfirmDeleteDialog
        open={deleting}
        title={`Delete this ${word}?`}
        description="Its versions are deleted with it. What it cites stays. You can't undo this."
        confirmLabel={`Delete ${word}`}
        isPending={actions.remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await actions.remove.mutateAsync(artifactId);
            router.push(ROUTES.project(projectId, 'artifacts'));
          } catch {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}

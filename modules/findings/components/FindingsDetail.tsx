'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Eye, Link2, Plus, Save, Send, Trash2, Undo2 } from 'lucide-react';
import { useArtifacts } from '@/modules/artifacts';
import { useCurrentUser } from '@/modules/auth';
import { useDecisions, useInsights, useOpportunities } from '@/modules/knowledge';
import { useProject } from '@/modules/projects';
import { useWorkspaceAccess } from '@/modules/workspace';
import { PageActions } from '@/modules/shell';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { Tabs } from '@/shared/components/Tabs';
import { ROUTES } from '@/shared/constants/routes';
import { formatDate } from '@/shared/utils/format';
import {
  addBlock,
  BLOCK_LABELS,
  blocksAreValid,
  hasNewerVersion,
  moveBlock,
  newBlockId,
  removeBlock,
  updateBlockText,
  usedRefs,
} from '../domain/findings.domain';
import {
  useFindingsActions,
  useFindingsPage,
  useFindingsReactions,
  useFindingsStats,
  useFindingsView,
  useReact,
} from '../hooks/use-findings';
import type { BlockKind, FindingsBlock, FindingsPage } from '../types/findings.types';
import { FindingsPageView } from './FindingsPageView';
import { ShareFindingsDialog } from './ShareFindingsDialog';

interface FindingsDetailProps {
  projectId: string;
  pageId: string;
}

type Tab = 'edit' | 'preview' | 'activity';

function Skel() {
  return (
    <div className="px-6 py-6" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <Skeleton className="mb-3 h-7 w-64" />
      <Skeleton className="mb-8 h-4 w-96" />
      <Skeleton className="h-96 w-full rounded-card" />
    </div>
  );
}

/**
 * One Findings page. Researchers edit the draft, preview it exactly as readers
 * will see it, publish, and share a link. Viewers (free seats) read the
 * published page and can mark a block helpful or send a question.
 */
export function FindingsDetail({ projectId, pageId }: FindingsDetailProps) {
  const { user } = useCurrentUser();
  const { canEdit } = useWorkspaceAccess();
  const { data: project } = useProject(projectId);
  const page = useFindingsPage(projectId, pageId);

  if (page.isLoading) return <Skel />;
  if (page.isError) return <NetworkError onRetry={() => page.refetch()} />;
  const p = page.data;
  if (!p || p.projectId !== projectId) {
    return (
      <NotFound
        resource="Findings page"
        action={
          <Link
            href={ROUTES.project(projectId, 'findings')}
            className={buttonVariants({ variant: 'secondary' })}
          >
            Back to findings
          </Link>
        }
      />
    );
  }
  const readOnly = project?.status === 'archived';
  return canEdit && !readOnly ? (
    <Editor key={p.id} projectId={projectId} page={p} userId={user?.id} />
  ) : (
    <ReaderView projectId={projectId} page={p} userId={user?.id} />
  );
}

function ReaderView({
  projectId,
  page,
  userId,
}: {
  projectId: string;
  page: FindingsPage;
  userId: string | undefined;
}) {
  const view = useFindingsView(projectId, page.id, false);
  const reactions = useFindingsReactions(projectId, page.id, userId);
  const react = useReact(projectId, page.id);
  if (view.isLoading) return <Skel />;
  if (view.isError) return <NetworkError onRetry={() => view.refetch()} />;
  if (!view.data) {
    return (
      <div className="px-6 py-8">
        <Notification tone="info" title="This page is not published">
          The author has not published it yet, or has taken it down.
        </Notification>
      </div>
    );
  }
  return (
    <FindingsPageView
      page={view.data}
      reactions={{
        data: reactions.data,
        onReact: (blockId, kind) => react.mutate({ blockId, kind }),
      }}
    />
  );
}

function Editor({
  projectId,
  page,
  userId,
}: {
  projectId: string;
  page: FindingsPage;
  userId: string | undefined;
}) {
  const router = useRouter();
  const actions = useFindingsActions(projectId, userId);
  const insights = useInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const decisions = useDecisions(projectId);
  const artifacts = useArtifacts(projectId);
  const [tab, setTab] = useState<Tab>('edit');
  const [title, setTitle] = useState(page.title);
  const [intro, setIntro] = useState(page.intro ?? '');
  const [blocks, setBlocks] = useState<FindingsBlock[]>(page.blocks);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pick, setPick] = useState<BlockKind | ''>('');

  const dirty =
    title.trim() !== page.title ||
    (intro.trim() || null) !== page.intro ||
    JSON.stringify(blocks) !== JSON.stringify(page.blocks);
  const valid = title.trim().length > 0 && blocksAreValid(blocks);
  const published = page.status === 'published';

  const labelOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of insights.data ?? []) m.set(i.id, i.statement);
    for (const o of opportunities.data ?? []) m.set(o.id, o.title);
    for (const d of decisions.data ?? []) m.set(d.id, d.title);
    for (const a of artifacts.data ?? []) m.set(a.id, a.title);
    return m;
  }, [insights.data, opportunities.data, decisions.data, artifacts.data]);

  const choices = (kind: BlockKind): { id: string; label: string }[] => {
    const used = usedRefs(blocks, kind);
    switch (kind) {
      case 'insight':
        return (insights.data ?? [])
          .filter((i) => i.validationStatus === 'accepted' && !used.has(i.id))
          .map((i) => ({ id: i.id, label: i.statement }));
      case 'opportunity':
        return (opportunities.data ?? [])
          .filter((o) => o.validationStatus === 'accepted' && !used.has(o.id))
          .map((o) => ({ id: o.id, label: o.title }));
      case 'decision':
        return (decisions.data ?? [])
          .filter((d) => d.status === 'accepted' && !used.has(d.id))
          .map((d) => ({ id: d.id, label: d.title }));
      case 'artifact':
        return (artifacts.data ?? [])
          .filter((a) => a.status !== 'archived' && !used.has(a.id))
          .map((a) => ({ id: a.id, label: a.title }));
      default:
        return [];
    }
  };

  const save = () =>
    actions.save.mutateAsync({
      pageId: page.id,
      title: title.trim(),
      intro: intro.trim() || null,
      blocks,
    });

  return (
    <>
      <PageActions>
        <IconButton icon={Trash2} label="Delete page" size="sm" onClick={() => setDeleting(true)} />
      </PageActions>

      <div className="flex flex-col gap-4 px-6 py-5 lg:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={ROUTES.project(projectId, 'findings')}
              className="type-caption text-fg-secondary hover:text-fg"
            >
              Findings
            </Link>
            <span className="type-caption text-fg-muted" aria-hidden="true">
              /
            </span>
            <Badge tone={published ? 'success' : 'neutral'} dot>
              {published
                ? `Published ${page.publishedAt ? formatDate(page.publishedAt) : ''}`
                : 'Draft'}
            </Badge>
            {published && page.hasUnpublishedChanges && !dirty && (
              <Badge tone="warning">Unpublished changes</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={Save}
              disabled={!dirty || !valid}
              isLoading={actions.save.isPending}
              loadingText="Saving…"
              onClick={() => void save()}
            >
              Save draft
            </Button>
            <Button
              size="sm"
              leadingIcon={Send}
              disabled={!valid || (published && !dirty && !page.hasUnpublishedChanges)}
              isLoading={actions.publish.isPending}
              loadingText="Publishing…"
              onClick={async () => {
                if (dirty) await save();
                await actions.publish.mutateAsync(page.id);
              }}
            >
              {published ? 'Publish update' : 'Publish'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={Link2}
              disabled={!published}
              onClick={() => setSharing(true)}
            >
              Share
            </Button>
            {published && (
              <Button
                size="sm"
                variant="ghost"
                leadingIcon={Undo2}
                isLoading={actions.unpublish.isPending}
                onClick={() => actions.unpublish.mutate(page.id)}
              >
                Unpublish
              </Button>
            )}
          </div>
        </div>

        <Tabs
          label="Findings page"
          value={tab}
          onValueChange={(id) => setTab(id as Tab)}
          items={[
            { id: 'edit', label: 'Edit' },
            { id: 'preview', label: 'Preview' },
            { id: 'activity', label: 'Activity' },
          ]}
        >
          {(selected) => (
            <div className="pt-4">
              {selected === 'edit' && (
                <div className="mx-auto flex max-w-3xl flex-col gap-5">
                  <Field label="Title">
                    <Input
                      value={title}
                      maxLength={200}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Introduction"
                    optional
                    helperText="A few lines that tell a busy reader what this page is for."
                  >
                    <Textarea
                      rows={3}
                      maxLength={5000}
                      value={intro}
                      onChange={(e) => setIntro(e.target.value)}
                    />
                  </Field>

                  <div className="flex flex-col gap-2">
                    <h2 className="type-heading-sm text-fg">Content</h2>
                    {blocks.length === 0 && (
                      <p className="type-body-sm text-fg-secondary">
                        Add a heading, some text, or the accepted insights, opportunities and
                        decisions you want people to see.
                      </p>
                    )}
                    <ol className="flex flex-col gap-2" aria-label="Page content">
                      {blocks.map((b, n) => (
                        <li
                          key={b.id}
                          className="flex items-start gap-2 rounded-card border border-border bg-surface p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="mb-1 type-label text-fg-secondary">
                              {BLOCK_LABELS[b.kind]}
                            </p>
                            {b.kind === 'heading' || b.kind === 'text' ? (
                              b.kind === 'heading' ? (
                                <Input
                                  aria-label="Heading text"
                                  value={b.text ?? ''}
                                  maxLength={200}
                                  onChange={(e) =>
                                    setBlocks(updateBlockText(blocks, b.id, e.target.value))
                                  }
                                />
                              ) : (
                                <Textarea
                                  aria-label="Text"
                                  rows={3}
                                  maxLength={5000}
                                  value={b.text ?? ''}
                                  onChange={(e) =>
                                    setBlocks(updateBlockText(blocks, b.id, e.target.value))
                                  }
                                />
                              )
                            ) : (
                              <p className="type-body-sm text-fg">
                                {labelOf.get(b.ref ?? '') ?? 'An item that is no longer available'}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center">
                            <IconButton
                              icon={ArrowUp}
                              label="Move up"
                              size="sm"
                              disabled={n === 0}
                              onClick={() => setBlocks(moveBlock(blocks, b.id, -1))}
                            />
                            <IconButton
                              icon={ArrowDown}
                              label="Move down"
                              size="sm"
                              disabled={n === blocks.length - 1}
                              onClick={() => setBlocks(moveBlock(blocks, b.id, 1))}
                            />
                            <IconButton
                              icon={Trash2}
                              label="Remove from page"
                              size="sm"
                              onClick={() => setBlocks(removeBlock(blocks, b.id))}
                            />
                          </div>
                        </li>
                      ))}
                    </ol>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        leadingIcon={Plus}
                        onClick={() =>
                          setBlocks(
                            addBlock(blocks, {
                              id: newBlockId(),
                              kind: 'heading',
                              text: 'New heading',
                            }),
                          )
                        }
                      >
                        Heading
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        leadingIcon={Plus}
                        onClick={() =>
                          setBlocks(
                            addBlock(blocks, {
                              id: newBlockId(),
                              kind: 'text',
                              text: 'Write here',
                            }),
                          )
                        }
                      >
                        Text
                      </Button>
                      <Select
                        size="sm"
                        aria-label="Add an item"
                        value={pick}
                        onChange={(e) => setPick(e.target.value as BlockKind | '')}
                        className="w-44"
                      >
                        <option value="">Add an item…</option>
                        <option value="insight">Insight</option>
                        <option value="opportunity">Opportunity</option>
                        <option value="decision">Decision</option>
                        <option value="artifact">Artifact</option>
                      </Select>
                      {pick && (
                        <Select
                          size="sm"
                          aria-label={`Choose ${BLOCK_LABELS[pick].toLowerCase()}`}
                          value=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            setBlocks(
                              addBlock(blocks, {
                                id: newBlockId(),
                                kind: pick,
                                ref: e.target.value,
                              }),
                            );
                            setPick('');
                          }}
                          className="w-72"
                        >
                          <option value="">
                            {choices(pick).length === 0
                              ? pick === 'artifact'
                                ? 'No artifacts to add'
                                : `No accepted ${BLOCK_LABELS[pick].toLowerCase()}s to add`
                              : `Choose ${BLOCK_LABELS[pick].toLowerCase()}…`}
                          </option>
                          {choices(pick).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label.length > 80 ? `${c.label.slice(0, 79)}…` : c.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>
                    <p className="type-caption text-fg-secondary">
                      Only accepted insights, opportunities and decisions can go on a page. Readers
                      see their current words, and only quotes the participant agreed to share.
                    </p>
                  </div>
                </div>
              )}

              {selected === 'preview' && (
                <PreviewTab
                  projectId={projectId}
                  pageId={page.id}
                  dirty={dirty}
                  publishedAt={page.publishedAt}
                />
              )}
              {selected === 'activity' && (
                <ActivityTab
                  projectId={projectId}
                  pageId={page.id}
                  published={published}
                  blocks={page.blocks}
                />
              )}
            </div>
          )}
        </Tabs>
      </div>

      <ShareFindingsDialog
        open={sharing}
        onClose={() => setSharing(false)}
        projectId={projectId}
        pageId={page.id}
      />
      <ConfirmDeleteDialog
        open={deleting}
        title="Delete this page?"
        description="Its links stop working and its activity is removed. The insights and quotes it showed are not touched."
        confirmLabel="Delete page"
        isPending={actions.remove.isPending}
        onConfirm={() =>
          actions.remove.mutate(page.id, {
            onSuccess: () => router.push(ROUTES.project(projectId, 'findings')),
          })
        }
        onClose={() => setDeleting(false)}
      />
    </>
  );
}

function PreviewTab({
  projectId,
  pageId,
  dirty,
  publishedAt,
}: {
  projectId: string;
  pageId: string;
  dirty: boolean;
  publishedAt: string | null;
}) {
  const view = useFindingsView(projectId, pageId, true);
  if (view.isLoading) return <Skeleton className="mx-auto h-96 w-full max-w-3xl rounded-card" />;
  if (view.isError) return <NetworkError onRetry={() => view.refetch()} />;
  if (!view.data) return <p className="type-body-sm text-fg-secondary">Nothing to preview yet.</p>;
  const newer = view.data.blocks.filter((b) => hasNewerVersion(b, publishedAt)).length;
  return (
    <div className="flex flex-col gap-3">
      {dirty && (
        <Notification tone="warning" title="You have unsaved changes">
          Save the draft to see them here.
        </Notification>
      )}
      {newer > 0 && (
        <Notification
          tone="info"
          title={`${newer === 1 ? '1 item has' : `${newer} items have`} changed since you published`}
        >
          Readers still see the old words until you publish an update.
        </Notification>
      )}
      <div className="rounded-card border border-border bg-canvas">
        <FindingsPageView page={view.data} publishedAt={publishedAt} />
      </div>
    </div>
  );
}

function ActivityTab({
  projectId,
  pageId,
  published,
  blocks,
}: {
  projectId: string;
  pageId: string;
  published: boolean;
  blocks: FindingsBlock[];
}) {
  const { user } = useCurrentUser();
  const stats = useFindingsStats(projectId, pageId);
  const reactions = useFindingsReactions(projectId, pageId, user?.id);
  const view = useFindingsView(projectId, pageId, true);
  const names = new Map(
    (view.data?.blocks ?? []).map((b) => [
      b.id,
      b.kind === 'insight'
        ? b.statement
        : 'title' in b
          ? b.title
          : b.kind === 'artifact'
            ? b.artifact.title
            : b.text,
    ]),
  );
  if (!published) {
    return (
      <p className="mx-auto max-w-3xl type-body-sm text-fg-secondary">
        Publish the page to see how it is read.
      </p>
    );
  }
  if (stats.isLoading) return <Skeleton className="mx-auto h-40 w-full max-w-3xl rounded-card" />;
  if (stats.isError) return <NetworkError onRetry={() => stats.refetch()} />;
  const s = stats.data;
  const max = Math.max(1, ...(s?.days ?? []).map((d) => d.views));
  const reacted = blocks.filter((b) => {
    const c = reactions.data?.counts[b.id];
    return !!c && c.helpful + c.question > 0;
  });
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="grid grid-cols-3 gap-3">
        {[
          ['Views, last 14 days', s?.views ?? 0],
          ['Visitors', s?.uniques ?? 0],
          ['Evidence opened', s?.expands ?? 0],
        ].map(([label, n]) => (
          <div key={label} className="rounded-card border border-border bg-surface p-4">
            <p className="type-heading-lg text-fg">{n}</p>
            <p className="type-caption text-fg-secondary">{label}</p>
          </div>
        ))}
      </div>
      {(s?.days.length ?? 0) > 0 ? (
        <div className="flex h-24 items-end gap-1" role="img" aria-label="Views per day">
          {s?.days.map((d) => (
            <div
              key={d.day}
              title={`${d.day}: ${d.views} views`}
              className="flex-1 rounded-t-xs bg-accent"
              style={{ height: `${Math.max(6, (d.views / max) * 100)}%` }}
            />
          ))}
        </div>
      ) : (
        <p className="type-body-sm text-fg-secondary">
          No views yet. Counts are totals per day; Resigna stores no IP address and no names.
        </p>
      )}
      {Object.keys(s?.expandsByBlock ?? {}).length > 0 && (
        <div>
          <h3 className="mb-2 type-heading-sm text-fg">Most opened evidence</h3>
          <ul role="list" className="flex flex-col gap-1.5">
            {Object.entries(s?.expandsByBlock ?? {})
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([id, n]) => (
                <li key={id} className="flex items-center justify-between gap-3 type-body-sm">
                  <span className="min-w-0 truncate text-fg">{names.get(id) ?? 'A block'}</span>
                  <span className="text-fg-secondary">{n}×</span>
                </li>
              ))}
          </ul>
        </div>
      )}
      {reacted.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 type-heading-sm text-fg">
            <Eye size={16} aria-hidden="true" /> Reactions from signed-in readers
          </h3>
          <ul role="list" className="flex flex-col gap-1.5">
            {reacted.map((b) => {
              const c = reactions.data?.counts[b.id];
              return (
                <li key={b.id} className="flex items-center justify-between gap-3 type-body-sm">
                  <span className="min-w-0 truncate text-fg">{names.get(b.id) ?? 'A block'}</span>
                  <span className="shrink-0 text-fg-secondary">
                    {c?.helpful ?? 0} helpful · {c?.question ?? 0} questions
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

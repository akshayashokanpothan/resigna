'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  Compass,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import {
  AITag,
  SuggestionBadge,
  SuggestionRow,
  SuggestionViewToggle,
} from '@/modules/ai/components/SuggestionRow';
import { useSuggestionView } from '@/stores/suggestion-view.store';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Select, Textarea } from '@/shared/components/Input';
import { Menu } from '@/shared/components/Menu';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  OPPORTUNITY_KIND_LABELS,
  PRIORITY_LABELS,
  RISK_LABELS,
  sortOpportunities,
} from '../domain/opportunities.domain';
import { useInsights } from '../hooks/use-insights';
import {
  opportunitiesRunKey,
  useDecisions,
  useInsightRisks,
  useOpportunities,
  useOpportunityActions,
  useSuggestOpportunities,
} from '../hooks/use-opportunities';
import {
  OPPORTUNITY_KINDS,
  type Insight,
  type InsightRisk,
  type Opportunity,
  type OpportunityInput,
  type OpportunityKind,
  type OpportunityPriority,
} from '../types/knowledge.types';
import { LinkPicker } from './LinkPicker';

interface OpportunityListProps {
  projectId: string;
  readOnly?: boolean;
}

/**
 * The Opportunities tab (Phase 6a): design opportunities, most often "How
 * might we…" questions, each linked to the accepted insights it comes from.
 * AI suggestions wait for a person to accept, edit or dismiss them.
 */
export function OpportunityList({ projectId, readOnly }: OpportunityListProps) {
  const { user } = useCurrentUser();
  const opportunities = useOpportunities(projectId);
  const insights = useInsights(projectId);
  const decisions = useDecisions(projectId);
  const risks = useInsightRisks(projectId);
  const suggest = useSuggestOpportunities(projectId);
  const actions = useOpportunityActions(projectId, user?.id);
  const status = useAIStatus();
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; item: Opportunity }>();
  const [deleting, setDeleting] = useState<Opportunity | null>(null);

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const accepted = (insights.data ?? []).filter((i) => i.validationStatus === 'accepted');
  const insightById = new Map((insights.data ?? []).map((i) => [i.id, i]));
  const decisionById = new Map((decisions.data ?? []).map((d) => [d.id, d]));
  const list = sortOpportunities(opportunities.data ?? []);

  const newButton = !readOnly && (
    <Button
      size="sm"
      variant="ghost"
      leadingIcon={Plus}
      onClick={() => setDialog({ mode: 'create' })}
    >
      New opportunity
    </Button>
  );

  return (
    <>
      <div
        role="region"
        aria-label="Opportunities actions"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-accent-subtle px-4 py-2.5"
      >
        <span className="flex min-w-0 items-center gap-2 type-caption text-fg-secondary">
          <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
          {status.isLoading
            ? 'AI suggestions'
            : !aiOn
              ? 'AI is off. Turn it on in Settings to get “How might we” suggestions.'
              : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} frames a “How might we” for each accepted insight that has no opportunity yet.`}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {list.some((o) => o.validationStatus === 'suggested') && <SuggestionViewToggle />}
          {!readOnly && (
            <span className="flex gap-2">
              {list.length > 0 && newButton}
              <Button
                size="sm"
                leadingIcon={Sparkles}
                disabled={!aiOn || atCap || suggest.isPending || accepted.length === 0}
                title={accepted.length === 0 ? 'Accept an insight first' : undefined}
                isLoading={suggest.isPending}
                loadingText="Suggesting…"
                onClick={() => suggest.mutate()}
              >
                Suggest opportunities
              </Button>
            </span>
          )}
        </span>
      </div>
      <AIRunSteps
        runKey={opportunitiesRunKey(projectId)}
        className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-2xl"
      />

      {opportunities.isLoading ? (
        <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>
      ) : opportunities.isError ? (
        <p className="p-4 type-body-sm text-danger-text">Could not load opportunities.</p>
      ) : list.length === 0 ? (
        <EmptyState
          size="compact"
          icon={Compass}
          title="No opportunities yet"
          description={
            accepted.length === 0
              ? 'Opportunities come from insights. Accept an insight on the Insights tab first, then turn it into a “How might we” question.'
              : 'Turn your accepted insights into “How might we” questions, problems to solve or recommendations. Each one stays linked to the insights behind it.'
          }
          action={
            readOnly ? undefined : accepted.length === 0 ? (
              <Link
                href={ROUTES.project(projectId, 'insights')}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Go to Insights
              </Link>
            ) : (
              <span className="flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  leadingIcon={Sparkles}
                  disabled={!aiOn || atCap || suggest.isPending}
                  isLoading={suggest.isPending}
                  loadingText="Suggesting…"
                  onClick={() => suggest.mutate()}
                >
                  Suggest your first opportunities
                </Button>
                {newButton}
              </span>
            )
          }
        />
      ) : (
        <ul role="list" aria-label="Opportunities" className="flex flex-col gap-3 p-4">
          {list.map((o) => (
            <OpportunityCard
              key={o.id}
              projectId={projectId}
              item={o}
              insights={o.insightIds
                .map((id) => insightById.get(id))
                .filter((i): i is Insight => !!i)}
              risks={risks.data}
              decisions={o.decisionIds
                .map((id) => decisionById.get(id))
                .filter((d): d is NonNullable<typeof d> => !!d)}
              readOnly={readOnly}
              busy={actions.review.isPending || actions.prioritize.isPending}
              onAccept={() => actions.review.mutate({ id: o.id, accept: true })}
              onDismiss={() => actions.review.mutate({ id: o.id, accept: false })}
              onEdit={() => setDialog({ mode: 'edit', item: o })}
              onDelete={() => setDeleting(o)}
              onPriority={(priority) => actions.prioritize.mutate({ id: o.id, priority })}
            />
          ))}
        </ul>
      )}

      <Dialog
        open={!!dialog}
        onClose={() => setDialog(undefined)}
        size="lg"
        title={dialog?.mode === 'edit' ? 'Edit opportunity' : 'New opportunity'}
        description="A problem worth solving, framed so it opens up ideas. Link the insights it comes from."
      >
        {dialog && (
          <OpportunityForm
            key={dialog.mode === 'edit' ? dialog.item.id : 'new'}
            item={dialog.mode === 'edit' ? dialog.item : undefined}
            insights={accepted}
            isPending={
              actions.create.isPending || actions.update.isPending || actions.review.isPending
            }
            onClose={() => setDialog(undefined)}
            onSave={async (input) => {
              if (dialog.mode === 'create') await actions.create.mutateAsync(input);
              else if (dialog.item.validationStatus === 'suggested')
                await actions.review.mutateAsync({
                  id: dialog.item.id,
                  accept: true,
                  edits: input,
                });
              else await actions.update.mutateAsync({ id: dialog.item.id, input });
            }}
          />
        )}
      </Dialog>
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this opportunity?"
        description={
          deleting?.decisionIds.length
            ? `${deleting.decisionIds.length} ${deleting.decisionIds.length === 1 ? 'decision links' : 'decisions link'} to it and will lose that link. Its insights stay. You can't undo this.`
            : "Its insights stay. You can't undo this."
        }
        confirmLabel="Delete opportunity"
        isPending={actions.remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await actions.remove.mutateAsync(deleting.id).catch(() => undefined);
          setDeleting(null);
        }}
      />
    </>
  );
}

function OpportunityCard({
  projectId,
  item: o,
  insights,
  risks,
  decisions,
  readOnly,
  busy,
  onAccept,
  onDismiss,
  onEdit,
  onDelete,
  onPriority,
}: {
  projectId: string;
  item: Opportunity;
  insights: Insight[];
  risks: Map<string, InsightRisk> | undefined;
  decisions: { id: string; title: string }[];
  readOnly?: boolean;
  busy: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPriority: (p: OpportunityPriority | null) => void;
}) {
  const isDraft = o.validationStatus === 'suggested';
  const view = useSuggestionView();
  if (isDraft && view === 'list') {
    // List view: an AI draft is one line until opened; accepting it turns it into the full card.
    return (
      <li
        id={`opportunity-${o.id}`}
        aria-label={`Opportunity: ${o.title}`}
        className="rounded-card border border-dashed border-accent-border bg-surface"
      >
        <SuggestionRow
          tag={
            <>
              <AITag />
              <AITag tone="neutral" srText="">
                {OPPORTUNITY_KIND_LABELS[o.kind]}
              </AITag>
            </>
          }
          title={o.title}
          titleHint={o.title}
          meta={
            insights.length === 0
              ? 'No insights linked'
              : `From ${insights.length} ${insights.length === 1 ? 'insight' : 'insights'}`
          }
          reason={o.aiRationale}
          actions={
            !readOnly && (
              <>
                <Button size="sm" leadingIcon={Check} disabled={busy} onClick={onAccept}>
                  Accept
                </Button>
                <IconButton icon={Pencil} size="sm" label="Edit" disabled={busy} onClick={onEdit} />
                <IconButton
                  icon={X}
                  size="sm"
                  label="Dismiss"
                  tooltipSide="left"
                  disabled={busy}
                  onClick={onDismiss}
                />
              </>
            )
          }
        >
          {o.description && <p className="type-body-sm text-fg-secondary">{o.description}</p>}
          <LinkedInsights projectId={projectId} insights={insights} risks={risks} />
        </SuggestionRow>
      </li>
    );
  }
  return (
    <li
      id={`opportunity-${o.id}`}
      aria-label={`Opportunity: ${o.title}`}
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-surface-raised p-4',
        isDraft ? 'border-dashed border-accent-border' : 'border-border',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isDraft && <SuggestionBadge />}
            <Badge tone="neutral">{OPPORTUNITY_KIND_LABELS[o.kind]}</Badge>
            {o.priority && !isDraft && readOnly && (
              <Badge tone="info">{PRIORITY_LABELS[o.priority]}</Badge>
            )}
          </div>
          <p className="type-heading-sm text-fg">{o.title}</p>
          {o.description && <p className="type-body-sm text-fg-secondary">{o.description}</p>}
          {isDraft && o.aiRationale && (
            <p className="type-caption text-fg-secondary">{o.aiRationale}</p>
          )}
        </div>
        {!readOnly && !isDraft && (
          <div className="flex shrink-0 items-center gap-1">
            <Select
              size="sm"
              aria-label="Priority"
              value={o.priority ?? ''}
              disabled={busy}
              onChange={(e) => onPriority((e.target.value || null) as OpportunityPriority | null)}
              className="w-28"
            >
              <option value="">No priority</option>
              <option value="now">Now</option>
              <option value="next">Next</option>
              <option value="later">Later</option>
            </Select>
            <Menu
              label="Actions for opportunity"
              align="end"
              items={[
                { id: 'edit', label: 'Edit', icon: Pencil, onSelect: onEdit },
                {
                  id: 'delete',
                  label: 'Delete',
                  icon: Trash2,
                  destructive: true,
                  onSelect: onDelete,
                },
              ]}
              trigger={(props) => (
                <IconButton
                  {...props}
                  icon={MoreHorizontal}
                  label="Actions for opportunity"
                  tooltipSide="left"
                />
              )}
            />
          </div>
        )}
      </div>

      <LinkedInsights projectId={projectId} insights={insights} risks={risks} />

      {decisions.length > 0 && (
        <p className="type-caption text-fg-secondary">
          Used in {decisions.length === 1 ? 'a decision' : `${decisions.length} decisions`}:{' '}
          {decisions.map((d, n) => (
            <span key={d.id}>
              {n > 0 && ', '}
              <Link
                href={`${ROUTES.project(projectId, 'decisions')}#decision-${d.id}`}
                className="rounded-xs text-accent-text hover:underline focus-ring"
              >
                {d.title}
              </Link>
            </span>
          ))}
        </p>
      )}

      {!readOnly && isDraft && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" leadingIcon={Check} disabled={busy} onClick={onAccept}>
            Accept
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Pencil}
            disabled={busy}
            onClick={onEdit}
          >
            Edit
          </Button>
          <Button size="sm" variant="ghost" leadingIcon={X} disabled={busy} onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      )}
    </li>
  );
}

/** The insights an opportunity or decision rests on, with a warning on any that lost its footing. */
export function LinkedInsights({
  projectId,
  insights,
  risks,
  title,
}: {
  projectId: string;
  insights: Insight[];
  risks: Map<string, InsightRisk> | undefined;
  title?: string;
}) {
  const label =
    title ??
    (insights.length === 0
      ? 'No insights linked'
      : `From ${insights.length} ${insights.length === 1 ? 'insight' : 'insights'}`);
  return (
    <div className="flex flex-col gap-1.5">
      <p className={cn('type-label', insights.length ? 'text-fg-secondary' : 'text-warning-text')}>
        {label}
      </p>
      {insights.length > 0 && (
        <ul aria-label={label} className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
          {insights.map((i) => {
            const risk = risks?.get(i.id);
            return (
              <li key={i.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link
                  href={`${ROUTES.project(projectId, 'insights')}#insight-${i.id}`}
                  className="min-w-0 rounded-xs type-body-sm text-fg-secondary hover:text-fg focus-ring"
                >
                  {i.statement}
                </Link>
                {risk && (
                  <Badge tone="warning">
                    <AlertTriangle size={12} aria-hidden="true" />
                    {RISK_LABELS[risk]}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function OpportunityForm({
  item,
  insights,
  isPending,
  onClose,
  onSave,
}: {
  item?: Opportunity;
  insights: Insight[];
  isPending: boolean;
  onClose: () => void;
  onSave: (input: OpportunityInput) => Promise<void>;
}) {
  const [kind, setKind] = useState<OpportunityKind>(item?.kind ?? 'how_might_we');
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [priority, setPriority] = useState<OpportunityPriority | ''>(item?.priority ?? '');
  const [insightIds, setInsightIds] = useState<string[]>(item?.insightIds ?? []);
  const [error, setError] = useState<string>();

  // Keep links to insights that are no longer accepted visible, so saving doesn't drop them silently.
  const options = [
    ...insights,
    ...(item?.insightIds ?? [])
      .filter((id) => !insights.some((i) => i.id === id))
      .map((id) => ({ id, statement: 'An insight that is no longer accepted' }) as Insight),
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = title.trim();
    if (!text) return setError('Write the opportunity');
    if (text.length > 500) return setError('Keep it to 500 characters or fewer');
    try {
      await onSave({
        kind,
        title: text,
        description: description.trim() || null,
        priority: priority || null,
        insightIds,
      });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="opportunity-kind" label="Type">
        <Select value={kind} onChange={(e) => setKind(e.target.value as OpportunityKind)}>
          {OPPORTUNITY_KINDS.map((k) => (
            <option key={k} value={k}>
              {OPPORTUNITY_KIND_LABELS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="opportunity-title" label="Opportunity" error={error}>
        <Textarea
          rows={2}
          autoFocus
          placeholder={kind === 'how_might_we' ? 'How might we…?' : undefined}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field id="opportunity-description" label="Notes" optional>
        <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field id="opportunity-priority" label="Priority" optional>
        <Select
          value={priority}
          onChange={(e) => setPriority(e.target.value as OpportunityPriority | '')}
        >
          <option value="">No priority</option>
          <option value="now">Now</option>
          <option value="next">Next</option>
          <option value="later">Later</option>
        </Select>
      </Field>
      <LinkPicker
        legend="Insights it comes from"
        empty="No accepted insights yet. You can link them later."
        items={options.map((i) => ({ id: i.id, label: i.statement }))}
        selected={insightIds}
        onChange={setInsightIds}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          {item?.validationStatus === 'suggested'
            ? 'Save and accept'
            : item
              ? 'Save changes'
              : 'Add opportunity'}
        </Button>
      </div>
    </form>
  );
}

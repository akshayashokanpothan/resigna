'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Ticket,
  Trash2,
  X,
} from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { CreateTicketDialog, InsightTickets } from '@/modules/actions';
import { AuthorChip, useProjectPeople } from '@/modules/collaboration';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import {
  AITag,
  ReviewStateBadge,
  ReviewSummary,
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
  insightsRunKey,
  useDraftInsights,
  useInsightActions,
  useInsights,
} from '../hooks/use-insights';
import { usageByInsight } from '../domain/opportunities.domain';
import { useDecisions, useOpportunities } from '../hooks/use-opportunities';
import { useThemes } from '../hooks/use-themes';
import { InsightTrace } from './InsightTrace';
import { RelatedDisclosure } from './RelatedKnowledge';
import type {
  Insight,
  InsightConfidence,
  InsightInput,
  InsightQuote,
} from '../types/knowledge.types';

interface InsightListProps {
  projectId: string;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

const CONFIDENCE_TAG: Record<InsightConfidence, 'accent' | 'warning' | 'neutral'> = {
  high: 'neutral',
  medium: 'neutral',
  low: 'warning',
};

const CONFIDENCE: Record<
  InsightConfidence,
  { label: string; tone: 'success' | 'info' | 'warning' }
> = {
  high: { label: 'High confidence', tone: 'success' },
  medium: { label: 'Medium confidence', tone: 'info' },
  low: { label: 'Low confidence', tone: 'warning' },
};

/**
 * The Insights tab (Phase 4b): findings drafted from accepted themes. Each
 * shows its confidence and why, the quotes it rests on and any that push
 * back. Drafts wait for a person to accept, edit or dismiss them.
 */
export function InsightList({ projectId, participantLabels, readOnly }: InsightListProps) {
  const { user } = useCurrentUser();
  const insights = useInsights(projectId);
  const themes = useThemes(projectId);
  const draft = useDraftInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const decisions = useDecisions(projectId);
  const actions = useInsightActions(projectId, user?.id);
  const status = useAIStatus();
  const [editing, setEditing] = useState<Insight | null>(null);
  const [deleting, setDeleting] = useState<Insight | null>(null);

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const acceptedThemes = (themes.data ?? []).filter((t) => t.validationStatus === 'accepted');
  const list = insights.data ?? [];
  const usage = usageByInsight(opportunities.data ?? [], decisions.data ?? []);
  const deletingUsage = deleting ? usage.get(deleting.id) : undefined;

  const toolbar = (
    <div
      role="region"
      aria-label="Insights actions"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-accent-subtle px-4 py-2.5"
    >
      <span className="flex min-w-0 items-center gap-2 type-caption text-fg-secondary">
        <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
        {status.isLoading
          ? 'AI suggestions'
          : !aiOn
            ? 'AI is off. Turn it on in Settings to draft insights.'
            : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} drafts one insight per accepted theme and looks for quotes that push back.`}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {list.some((i) => i.validationStatus === 'suggested') && <SuggestionViewToggle />}
        {!readOnly && (
          <Button
            size="sm"
            leadingIcon={Sparkles}
            disabled={!aiOn || atCap || draft.isPending || acceptedThemes.length === 0}
            title={acceptedThemes.length === 0 ? 'Accept a theme first' : undefined}
            isLoading={draft.isPending}
            loadingText="Drafting…"
            onClick={() => draft.mutate()}
          >
            Draft insights
          </Button>
        )}
      </span>
    </div>
  );

  return (
    <>
      {toolbar}
      <AIRunSteps
        runKey={insightsRunKey(projectId)}
        className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-2xl"
      />
      {insights.isLoading ? (
        <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>
      ) : insights.isError ? (
        <p className="p-4 type-body-sm text-danger-text">Could not load insights.</p>
      ) : list.length === 0 ? (
        <EmptyState
          size="compact"
          icon={Lightbulb}
          title="No insights yet"
          description={
            acceptedThemes.length === 0
              ? 'Insights are drafted from themes. Group your observations on the Themes tab and accept a theme first.'
              : 'Draft insights from your accepted themes. Each one shows its confidence, the quotes it rests on and any that push back.'
          }
          action={
            readOnly ? undefined : acceptedThemes.length === 0 ? (
              <Link
                href={ROUTES.project(projectId, 'themes')}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Go to Themes
              </Link>
            ) : (
              <Button
                size="sm"
                leadingIcon={Sparkles}
                disabled={!aiOn || atCap || draft.isPending}
                title={!aiOn ? 'Turn AI on in Settings first' : undefined}
                isLoading={draft.isPending}
                loadingText="Drafting…"
                onClick={() => draft.mutate()}
              >
                Draft your first insights
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="px-4 pt-3">
            <ReviewSummary
              noun="insight"
              accepted={list.filter((i) => i.validationStatus !== 'suggested').length}
              suggested={list.filter((i) => i.validationStatus === 'suggested').length}
            />
          </div>
          <ul role="list" aria-label="Insights" className="flex flex-col gap-3 p-4">
            {list.map((insight) => (
              <InsightCard
                key={insight.id}
                projectId={projectId}
                insight={insight}
                participantLabels={participantLabels}
                usage={usage.get(insight.id)}
                readOnly={readOnly}
                busy={actions.review.isPending}
                onAccept={() => actions.review.mutate({ id: insight.id, accept: true })}
                onDismiss={() => actions.review.mutate({ id: insight.id, accept: false })}
                onEdit={() => setEditing(insight)}
                onDelete={() => setDeleting(insight)}
                onDismissQuote={(q) => actions.dismissQuote.mutate(q.linkId)}
              />
            ))}
          </ul>
        </>
      )}

      <InsightDialog
        insight={editing}
        isPending={actions.review.isPending || actions.update.isPending}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          if (!editing) return;
          if (editing.validationStatus === 'suggested') {
            await actions.review.mutateAsync({ id: editing.id, accept: true, edits: input });
          } else {
            await actions.update.mutateAsync({ id: editing.id, input });
          }
        }}
      />
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this insight?"
        description={
          deletingUsage && deletingUsage.opportunities.length + deletingUsage.decisions.length > 0
            ? `${[
                deletingUsage.decisions.length
                  ? `${deletingUsage.decisions.length} ${deletingUsage.decisions.length === 1 ? 'decision rests' : 'decisions rest'} on it`
                  : null,
                deletingUsage.opportunities.length
                  ? `${deletingUsage.opportunities.length} ${deletingUsage.opportunities.length === 1 ? 'opportunity comes' : 'opportunities come'} from it`
                  : null,
              ]
                .filter(Boolean)
                .join(
                  ' and ',
                )}, and will lose this link. Its themes and quotes stay. You can't undo this.`
            : "Its themes and quotes stay. You can't undo this."
        }
        confirmLabel="Delete insight"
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

function InsightCard({
  projectId,
  insight: i,
  participantLabels,
  usage,
  readOnly,
  busy,
  onAccept,
  onDismiss,
  onEdit,
  onDelete,
  onDismissQuote,
}: {
  projectId: string;
  insight: Insight;
  participantLabels: Map<string, string>;
  usage?: ReturnType<typeof usageByInsight> extends Map<string, infer U> ? U : never;
  readOnly?: boolean;
  busy: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDismissQuote: (q: InsightQuote) => void;
}) {
  const isDraft = i.validationStatus === 'suggested';
  const view = useSuggestionView();
  const [ticketOpen, setTicketOpen] = useState(false);
  const people = new Set(i.supports.map((q) => q.participantId).filter(Boolean));
  const supportTitle = `Supported by ${i.supports.length} ${i.supports.length === 1 ? 'quote' : 'quotes'}${
    people.size ? ` from ${people.size} ${people.size === 1 ? 'participant' : 'participants'}` : ''
  }`;
  const pushTitle = `${i.contradicts.length} ${i.contradicts.length === 1 ? 'quote pushes' : 'quotes push'} back`;
  if (isDraft && view === 'list') {
    // List view: an AI draft is one line until opened; accepting it turns it into the full card.
    return (
      <li
        id={`insight-${i.id}`}
        aria-label={`Insight: ${i.statement}`}
        className="rounded-card border border-dashed border-accent-border bg-surface"
      >
        <SuggestionRow
          tag={
            <>
              <AITag />
              {i.confidence && (
                <AITag tone={CONFIDENCE_TAG[i.confidence]} srText="">
                  {CONFIDENCE[i.confidence].label}
                </AITag>
              )}
            </>
          }
          title={i.statement}
          titleHint={i.statement}
          meta={`${i.supports.length} ${i.supports.length === 1 ? 'quote' : 'quotes'}${
            i.contradicts.length ? ` · ${i.contradicts.length} push back` : ''
          }`}
          reason={i.aiRationale}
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
          {i.themes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {i.themes.map((t) => (
                <Badge key={t.id} tone="neutral">
                  Theme: {t.name}
                </Badge>
              ))}
            </div>
          )}
          {i.confidence && i.confidenceBasis && (
            <p className="type-body-sm text-fg-secondary">
              <span className="text-fg">Why {i.confidence}:</span> {i.confidenceBasis}
            </p>
          )}
          <QuoteSection
            title={supportTitle}
            quotes={i.supports}
            projectId={projectId}
            participantLabels={participantLabels}
          />
          {i.contradicts.length > 0 && (
            <QuoteSection
              tone="warning"
              defaultOpen
              title={pushTitle}
              quotes={i.contradicts}
              projectId={projectId}
              participantLabels={participantLabels}
              onDismiss={readOnly ? undefined : onDismissQuote}
            />
          )}
          <InsightTrace insight={i} projectId={projectId} participantLabels={participantLabels} />
        </SuggestionRow>
      </li>
    );
  }
  return (
    <li
      id={`insight-${i.id}`}
      aria-label={`Insight: ${i.statement}`}
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-surface-raised p-4',
        isDraft ? 'border-dashed border-accent-border' : 'border-border',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isDraft && <SuggestionBadge />}
            <ReviewStateBadge state={isDraft ? 'suggested' : 'accepted'} />
            {i.confidence && (
              <Badge tone={CONFIDENCE[i.confidence].tone}>{CONFIDENCE[i.confidence].label}</Badge>
            )}
            {i.themes.map((t) => (
              <Badge key={t.id} tone="neutral">
                Theme: {t.name}
              </Badge>
            ))}
          </div>
          <p className="type-heading-sm text-fg">{i.statement}</p>
          <InsightAuthor projectId={projectId} createdBy={i.createdBy} origin={i.origin} />
          {i.confidence && i.confidenceBasis && (
            <p className="type-body-sm text-fg-secondary">
              <span className="text-fg">Why {i.confidence}:</span> {i.confidenceBasis}
            </p>
          )}
          {isDraft && i.aiRationale && (
            <p className="type-caption text-fg-secondary">{i.aiRationale}</p>
          )}
        </div>
        {!readOnly && !isDraft && (
          <Menu
            label="Actions for insight"
            align="end"
            items={[
              { id: 'edit', label: 'Edit', icon: Pencil, onSelect: onEdit },
              {
                id: 'ticket',
                label: 'Create ticket',
                icon: Ticket,
                onSelect: () => setTicketOpen(true),
              },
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
                label="Actions for insight"
                tooltipSide="left"
              />
            )}
          />
        )}
      </div>

      <QuoteSection
        title={`Supported by ${i.supports.length} ${i.supports.length === 1 ? 'quote' : 'quotes'}${
          people.size
            ? ` from ${people.size} ${people.size === 1 ? 'participant' : 'participants'}`
            : ''
        }`}
        quotes={i.supports}
        projectId={projectId}
        participantLabels={participantLabels}
      />
      {i.contradicts.length > 0 && (
        <QuoteSection
          tone="warning"
          defaultOpen
          title={`${i.contradicts.length} ${i.contradicts.length === 1 ? 'quote pushes' : 'quotes push'} back`}
          quotes={i.contradicts}
          projectId={projectId}
          participantLabels={participantLabels}
          onDismiss={readOnly ? undefined : onDismissQuote}
        />
      )}

      {usage && usage.opportunities.length + usage.decisions.length > 0 && (
        <div className="flex flex-col gap-1 type-caption text-fg-secondary">
          {usage.opportunities.length > 0 && (
            <p>
              <span className="text-fg">
                {usage.opportunities.length === 1
                  ? 'Opportunity:'
                  : `${usage.opportunities.length} opportunities:`}
              </span>{' '}
              {usage.opportunities.map((o, n) => (
                <span key={o.id}>
                  {n > 0 && ' · '}
                  <Link
                    href={`${ROUTES.project(projectId, 'opportunities')}#opportunity-${o.id}`}
                    className="rounded-xs text-accent-text hover:underline focus-ring"
                  >
                    {o.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
          {usage.decisions.length > 0 && (
            <p>
              <span className="text-fg">
                {usage.decisions.length === 1
                  ? 'Decision resting on it:'
                  : `${usage.decisions.length} decisions resting on it:`}
              </span>{' '}
              {usage.decisions.map((d, n) => (
                <span key={d.id}>
                  {n > 0 && ' · '}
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
        </div>
      )}

      <InsightTrace insight={i} projectId={projectId} participantLabels={participantLabels} />
      {!isDraft && <InsightTickets projectId={projectId} insightId={i.id} />}
      {!isDraft && <RelatedDisclosure kind="insight" id={i.id} projectId={projectId} />}
      {!isDraft && ticketOpen && (
        <CreateTicketDialog
          open
          onClose={() => setTicketOpen(false)}
          projectId={projectId}
          insightId={i.id}
          statement={i.statement}
        />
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

function QuoteSection({
  title,
  quotes,
  projectId,
  participantLabels,
  tone,
  defaultOpen = false,
  onDismiss,
}: {
  title: string;
  quotes: InsightQuote[];
  projectId: string;
  participantLabels: Map<string, string>;
  tone?: 'warning';
  defaultOpen?: boolean;
  onDismiss?: (q: InsightQuote) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-1 self-start rounded-xs type-label hover:underline focus-ring',
          tone === 'warning' ? 'text-warning-text' : 'text-accent-text',
        )}
      >
        {open ? (
          <ChevronDown size={14} aria-hidden="true" />
        ) : (
          <ChevronRight size={14} aria-hidden="true" />
        )}
        {title}
      </button>
      {open && (
        <ul
          aria-label={title}
          className={cn(
            'flex flex-col gap-1.5 border-l-2 pl-3',
            tone === 'warning' ? 'border-warning-text/60' : 'border-border',
          )}
        >
          {quotes.map((q) => (
            <li key={q.linkId} className="group flex items-start gap-2">
              <Link
                href={ROUTES.source(projectId, q.sourceId, q.evidenceId)}
                className="min-w-0 flex-1 rounded-xs type-body-sm text-fg-secondary hover:text-fg focus-ring"
              >
                <span className="line-clamp-3">“{q.content}”</span>
                <span className="type-caption text-fg-muted">
                  {q.participantId && participantLabels.get(q.participantId)
                    ? `${participantLabels.get(q.participantId)} · `
                    : ''}
                  {q.sourceTitle}
                </span>
              </Link>
              {onDismiss && (
                <IconButton
                  icon={X}
                  size="sm"
                  label="Doesn't push back"
                  tooltipSide="left"
                  onClick={() => onDismiss(q)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function InsightDialog({
  insight,
  isPending,
  onClose,
  onSave,
}: {
  insight: Insight | null;
  isPending: boolean;
  onClose: () => void;
  onSave: (input: InsightInput) => Promise<void>;
}) {
  return (
    <Dialog
      open={!!insight}
      onClose={onClose}
      title="Edit insight"
      description="A finding about people, in plain words. Say how sure you are and why."
    >
      {insight && (
        <InsightForm
          key={insight.id}
          insight={insight}
          isPending={isPending}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}

function InsightForm({
  insight,
  isPending,
  onClose,
  onSave,
}: {
  insight: Insight;
  isPending: boolean;
  onClose: () => void;
  onSave: (input: InsightInput) => Promise<void>;
}) {
  const [statement, setStatement] = useState(insight.statement);
  const [confidence, setConfidence] = useState<InsightConfidence | ''>(insight.confidence ?? '');
  const [basis, setBasis] = useState(insight.confidenceBasis ?? '');
  const [error, setError] = useState<{ statement?: string; basis?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = statement.trim();
    if (!text) return setError({ statement: 'Write the finding' });
    if (text.length > 1000) return setError({ statement: 'Keep it to 1,000 characters or fewer' });
    if (confidence && !basis.trim())
      return setError({ basis: 'Say why you chose this confidence' });
    try {
      await onSave({
        statement: text,
        confidence: confidence || null,
        confidenceBasis: basis.trim() || null,
      });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="insight-statement" label="Insight" error={error.statement}>
        <Textarea
          rows={3}
          autoFocus
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
        />
      </Field>
      <Field id="insight-confidence" label="Confidence" optional>
        <Select
          value={confidence}
          onChange={(e) => setConfidence(e.target.value as InsightConfidence | '')}
        >
          <option value="">Not set</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </Select>
      </Field>
      {confidence && (
        <Field id="insight-basis" label="Why this confidence" error={error.basis}>
          <Textarea rows={2} value={basis} onChange={(e) => setBasis(e.target.value)} />
        </Field>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          {insight.validationStatus === 'suggested' ? 'Save and accept' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

/** Who wrote (or asked the AI to draft) an insight. Only shown when more than one person works here. */
function InsightAuthor({
  projectId,
  createdBy,
  origin,
}: {
  projectId: string;
  createdBy: string | null | undefined;
  origin: string;
}) {
  const { people } = useProjectPeople(projectId);
  if (people.length < 2) return null;
  return (
    <AuthorChip
      projectId={projectId}
      createdBy={createdBy}
      origin={origin}
      verb={origin === 'ai' ? 'drafted this' : 'wrote this'}
    />
  );
}

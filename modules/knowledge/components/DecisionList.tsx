'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  CornerDownRight,
  Gavel,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { Menu, type MenuItem } from '@/shared/components/Menu';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { formatDate } from '@/shared/utils/format';
import {
  DECISION_STATUS,
  OPPORTUNITY_KIND_LABELS,
  sortDecisions,
  supersedeCandidates,
} from '../domain/opportunities.domain';
import { useInsights } from '../hooks/use-insights';
import {
  useDecisionActions,
  useDecisions,
  useInsightRisks,
  useOpportunities,
} from '../hooks/use-opportunities';
import type {
  Decision,
  DecisionInput,
  Insight,
  InsightRisk,
  Opportunity,
} from '../types/knowledge.types';
import { LinkPicker } from './LinkPicker';
import { LinkedInsights } from './OpportunityList';

interface DecisionListProps {
  projectId: string;
  readOnly?: boolean;
}

/**
 * The Decisions tab (Phase 6a): what the team decided and the insights and
 * opportunities it rests on. Decisions are made by people only. A decision is
 * flagged when an insight under it is dismissed or loses its evidence.
 */
export function DecisionList({ projectId, readOnly }: DecisionListProps) {
  const { user } = useCurrentUser();
  const decisions = useDecisions(projectId);
  const insights = useInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const risks = useInsightRisks(projectId);
  const actions = useDecisionActions(projectId, user?.id);
  const [dialog, setDialog] = useState<{ mode: 'create' } | { mode: 'edit'; item: Decision }>();
  const [superseding, setSuperseding] = useState<Decision | null>(null);
  const [deleting, setDeleting] = useState<Decision | null>(null);

  const all = decisions.data ?? [];
  const list = sortDecisions(all);
  const insightById = new Map((insights.data ?? []).map((i) => [i.id, i]));
  const opportunityById = new Map((opportunities.data ?? []).map((o) => [o.id, o]));
  const decisionById = new Map(all.map((d) => [d.id, d]));
  const acceptedInsights = (insights.data ?? []).filter((i) => i.validationStatus === 'accepted');
  const acceptedOpportunities = (opportunities.data ?? []).filter(
    (o) => o.validationStatus === 'accepted',
  );

  const newButton = !readOnly && (
    <Button size="sm" leadingIcon={Plus} onClick={() => setDialog({ mode: 'create' })}>
      Record decision
    </Button>
  );

  return (
    <>
      <div
        role="region"
        aria-label="Decisions actions"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5"
      >
        <span className="type-caption text-fg-secondary">
          Record what you decided and the insights it rests on, so anyone can see why later.
        </span>
        {list.length > 0 && newButton}
      </div>

      {decisions.isLoading ? (
        <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>
      ) : decisions.isError ? (
        <p className="p-4 type-body-sm text-danger-text">Could not load decisions.</p>
      ) : list.length === 0 ? (
        <EmptyState
          size="compact"
          icon={Gavel}
          title="No decisions yet"
          description="When the team decides something, record it here with the insights and opportunities behind it. If one of those insights later loses its evidence, the decision is flagged."
          action={newButton || undefined}
        />
      ) : (
        <ul role="list" aria-label="Decisions" className="flex flex-col gap-3 p-4">
          {list.map((d) => (
            <DecisionCard
              key={d.id}
              projectId={projectId}
              item={d}
              insights={d.insightIds
                .map((id) => insightById.get(id))
                .filter((i): i is Insight => !!i)}
              opportunities={d.opportunityIds
                .map((id) => opportunityById.get(id))
                .filter((o): o is Opportunity => !!o)}
              supersededBy={d.supersededBy ? decisionById.get(d.supersededBy) : undefined}
              risks={risks.data}
              readOnly={readOnly}
              busy={actions.setStatus.isPending}
              onEdit={() => setDialog({ mode: 'edit', item: d })}
              onStatus={(status) => actions.setStatus.mutate({ id: d.id, status })}
              onSupersede={
                supersedeCandidates(d, all).length > 0 ? () => setSuperseding(d) : undefined
              }
              onDelete={() => setDeleting(d)}
            />
          ))}
        </ul>
      )}

      <Dialog
        open={!!dialog}
        onClose={() => setDialog(undefined)}
        size="lg"
        title={dialog?.mode === 'edit' ? 'Edit decision' : 'Record a decision'}
        description="What was decided, why, and the research it rests on."
      >
        {dialog && (
          <DecisionForm
            key={dialog.mode === 'edit' ? dialog.item.id : 'new'}
            item={dialog.mode === 'edit' ? dialog.item : undefined}
            insights={acceptedInsights}
            opportunities={acceptedOpportunities}
            isPending={actions.create.isPending || actions.update.isPending}
            onClose={() => setDialog(undefined)}
            onSave={async (input) => {
              if (dialog.mode === 'create') await actions.create.mutateAsync(input);
              else await actions.update.mutateAsync({ decision: dialog.item, input });
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={!!superseding}
        onClose={() => setSuperseding(null)}
        title="Mark as superseded"
        description="Pick the decision that replaces this one. Both stay in the log."
      >
        {superseding && (
          <SupersedeForm
            candidates={supersedeCandidates(superseding, all)}
            isPending={actions.supersede.isPending}
            onClose={() => setSuperseding(null)}
            onSave={(byId) => actions.supersede.mutateAsync({ id: superseding.id, byId })}
          />
        )}
      </Dialog>
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this decision?"
        description="Its insights and opportunities stay. You can't undo this."
        confirmLabel="Delete decision"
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

function DecisionCard({
  projectId,
  item: d,
  insights,
  opportunities,
  supersededBy,
  risks,
  readOnly,
  busy,
  onEdit,
  onStatus,
  onSupersede,
  onDelete,
}: {
  projectId: string;
  item: Decision;
  insights: Insight[];
  opportunities: Opportunity[];
  supersededBy?: Decision;
  risks: Map<string, InsightRisk> | undefined;
  readOnly?: boolean;
  busy: boolean;
  onEdit: () => void;
  onStatus: (status: DecisionInput['status']) => void;
  onSupersede?: () => void;
  onDelete: () => void;
}) {
  const status = DECISION_STATUS[d.status];
  const atRisk = insights.filter((i) => risks?.has(i.id)).length;
  const menu: MenuItem[] = [
    { id: 'edit', label: 'Edit', icon: Pencil, onSelect: onEdit },
    ...(d.status !== 'accepted'
      ? [
          {
            id: 'accept',
            label: 'Mark accepted',
            icon: Check,
            onSelect: () => onStatus('accepted'),
          },
        ]
      : []),
    ...(d.status !== 'rejected'
      ? [{ id: 'reject', label: 'Mark rejected', icon: X, onSelect: () => onStatus('rejected') }]
      : []),
    ...(d.status !== 'proposed'
      ? [
          {
            id: 'proposed',
            label: 'Back to proposed',
            icon: RotateCcw,
            onSelect: () => onStatus('proposed'),
          },
        ]
      : []),
    ...(onSupersede && d.status !== 'superseded'
      ? [{ id: 'supersede', label: 'Superseded by…', icon: CornerDownRight, onSelect: onSupersede }]
      : []),
    { id: 'delete', label: 'Delete', icon: Trash2, destructive: true, onSelect: onDelete },
  ];

  return (
    <li
      id={`decision-${d.id}`}
      aria-label={`Decision: ${d.title}`}
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-surface-raised p-4',
        atRisk ? 'border-warning-text/50' : 'border-border',
        d.status === 'superseded' && 'opacity-75',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
            {d.decidedAt && d.status !== 'superseded' && (
              <span className="type-caption text-fg-secondary">
                {formatDate(d.decidedAt, { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            )}
          </div>
          <p className="type-heading-sm text-fg">{d.title}</p>
          {d.rationale && <p className="type-body-sm text-fg-secondary">{d.rationale}</p>}
          {supersededBy && (
            <p className="type-caption text-fg-secondary">
              Superseded by{' '}
              <Link
                href={`#decision-${supersededBy.id}`}
                className="rounded-xs text-accent-text hover:underline focus-ring"
              >
                {supersededBy.title}
              </Link>
            </p>
          )}
        </div>
        {!readOnly && (
          <Menu
            label="Actions for decision"
            align="end"
            items={menu}
            trigger={(props) => (
              <IconButton
                {...props}
                icon={MoreHorizontal}
                label="Actions for decision"
                tooltipSide="left"
                disabled={busy}
              />
            )}
          />
        )}
      </div>

      {atRisk > 0 && (
        <p
          role="note"
          className="flex items-start gap-2 rounded-sm bg-warning-subtle px-3 py-2 type-body-sm text-warning-text"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {atRisk === 1
            ? 'An insight this decision rests on has lost its footing. Check whether the decision still holds.'
            : `${atRisk} insights this decision rests on have lost their footing. Check whether the decision still holds.`}
        </p>
      )}

      <LinkedInsights
        projectId={projectId}
        insights={insights}
        risks={risks}
        title={
          insights.length === 0
            ? 'Not linked to any insight yet'
            : `Rests on ${insights.length} ${insights.length === 1 ? 'insight' : 'insights'}`
        }
      />

      {opportunities.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="type-label text-fg-secondary">
            {opportunities.length === 1 ? 'Opportunity' : `${opportunities.length} opportunities`}
          </p>
          <ul className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
            {opportunities.map((o) => (
              <li key={o.id}>
                <Link
                  href={`${ROUTES.project(projectId, 'opportunities')}#opportunity-${o.id}`}
                  className="rounded-xs type-body-sm text-fg-secondary hover:text-fg focus-ring"
                >
                  <span className="type-caption text-fg-muted">
                    {OPPORTUNITY_KIND_LABELS[o.kind]} ·{' '}
                  </span>
                  {o.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function DecisionForm({
  item,
  insights,
  opportunities,
  isPending,
  onClose,
  onSave,
}: {
  item?: Decision;
  insights: Insight[];
  opportunities: Opportunity[];
  isPending: boolean;
  onClose: () => void;
  onSave: (input: DecisionInput) => Promise<void>;
}) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [rationale, setRationale] = useState(item?.rationale ?? '');
  const [status, setStatus] = useState<DecisionInput['status']>(
    item && item.status !== 'superseded' ? item.status : 'proposed',
  );
  const [insightIds, setInsightIds] = useState<string[]>(item?.insightIds ?? []);
  const [opportunityIds, setOpportunityIds] = useState<string[]>(item?.opportunityIds ?? []);
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = title.trim();
    if (!text) return setError('Say what was decided');
    if (text.length > 500) return setError('Keep it to 500 characters or fewer');
    try {
      await onSave({
        title: text,
        rationale: rationale.trim() || null,
        status: item?.status === 'superseded' ? 'proposed' : status,
        insightIds,
        opportunityIds,
      });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  };

  const missing = (ids: string[], known: { id: string }[]) =>
    ids.filter((id) => !known.some((k) => k.id === id));

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="decision-title" label="Decision" error={error}>
        <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field id="decision-rationale" label="Why" optional>
        <Textarea rows={3} value={rationale} onChange={(e) => setRationale(e.target.value)} />
      </Field>
      {item?.status !== 'superseded' && (
        <Field id="decision-status" label="Status">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as DecisionInput['status'])}
          >
            <option value="proposed">Proposed</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
          </Select>
        </Field>
      )}
      <LinkPicker
        legend="Insights it rests on"
        empty="No accepted insights yet. You can link them later."
        items={[
          ...insights.map((i) => ({ id: i.id, label: i.statement })),
          ...missing(item?.insightIds ?? [], insights).map((id) => ({
            id,
            label: 'An insight that is no longer accepted',
          })),
        ]}
        selected={insightIds}
        onChange={setInsightIds}
      />
      <LinkPicker
        legend="Opportunities it answers"
        empty="No accepted opportunities yet."
        items={[
          ...opportunities.map((o) => ({
            id: o.id,
            label: o.title,
            meta: OPPORTUNITY_KIND_LABELS[o.kind],
          })),
          ...missing(item?.opportunityIds ?? [], opportunities).map((id) => ({
            id,
            label: 'An opportunity that is no longer accepted',
          })),
        ]}
        selected={opportunityIds}
        onChange={setOpportunityIds}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          {item ? 'Save changes' : 'Record decision'}
        </Button>
      </div>
    </form>
  );
}

function SupersedeForm({
  candidates,
  isPending,
  onClose,
  onSave,
}: {
  candidates: Decision[];
  isPending: boolean;
  onClose: () => void;
  onSave: (byId: string) => Promise<unknown>;
}) {
  const [byId, setById] = useState(candidates[0]?.id ?? '');
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!byId) return;
        try {
          await onSave(byId);
          onClose();
        } catch {
          // The mutation shows the error.
        }
      }}
    >
      <Field id="supersede-by" label="Replaced by">
        <Select value={byId} onChange={(e) => setById(e.target.value)}>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          Mark as superseded
        </Button>
      </div>
    </form>
  );
}

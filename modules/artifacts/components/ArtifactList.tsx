'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus, Sparkles } from '@/shared/icons';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { useCurrentUser } from '@/modules/auth';
import { useInsights, useOpportunities } from '@/modules/knowledge';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { ROUTES } from '@/shared/constants/routes';
import { formatRelativeDate } from '@/shared/utils/format';
import {
  ARTIFACT_TYPE_LABELS,
  emptyDoc,
  fromDraft,
  fromPersonaDraft,
  lineCount,
  type CiteLabels,
} from '../domain/artifact.domain';
import { TEMPLATE_LIST, TEMPLATES } from '../domain/templates';
import {
  artifactRunKey,
  useArtifactActions,
  useArtifacts,
  useDraftArtifact,
  useDraftPersona,
} from '../hooks/use-artifacts';
import type { ArtifactDoc, TemplateType } from '../types/artifacts.types';
import { ArtifactEditor } from './ArtifactEditor';
import { ArtifactIcon } from './ArtifactIcon';

interface ArtifactListProps {
  projectId: string;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

/**
 * The Artifacts tab (Phase 6b, 6c): personas, journey maps, reports, summaries
 * and opportunity maps built from the project's knowledge. Resigna Basic (or
 * Claude on the paid plan) drafts one from accepted insights and opportunities;
 * the draft is reviewed and edited here and nothing is saved until the
 * researcher saves it.
 */
export function ArtifactList({ projectId, participantLabels, readOnly }: ArtifactListProps) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const artifacts = useArtifacts(projectId);
  const insights = useInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const draftPersona = useDraftPersona(projectId);
  const draftArtifact = useDraftArtifact(projectId);
  const actions = useArtifactActions(projectId, user?.id);
  const status = useAIStatus();
  const [type, setType] = useState<TemplateType>('persona');
  const [review, setReview] = useState<{ doc: ArtifactDoc; runId?: string } | null>(null);

  const t = TEMPLATES[type];
  const word = t.label.toLowerCase();
  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const accepted = (insights.data ?? []).filter((i) => i.validationStatus === 'accepted');
  const acceptedOpps = (opportunities.data ?? []).filter((o) => o.validationStatus === 'accepted');
  const list = artifacts.data ?? [];
  const drafting = draftPersona.isPending || draftArtifact.isPending;
  const missing =
    type === 'opportunity_map'
      ? acceptedOpps.length === 0 && 'Accept an opportunity first'
      : accepted.length === 0 && 'Accept an insight first';

  const labels = (): CiteLabels => ({
    insights: new Map(accepted.map((i) => [i.id, i.statement])),
    opportunities: new Map(acceptedOpps.map((o) => [o.id, o.title])),
    quotes: new Map(
      accepted.flatMap((i) =>
        i.supports.map((q) => [
          q.evidenceId,
          {
            text: q.content,
            sourceId: q.sourceId,
            participant: q.participantId ? (participantLabels.get(q.participantId) ?? null) : null,
          },
        ]),
      ),
    ),
  });

  const startDraft = async () => {
    try {
      if (type === 'persona') {
        const result = await draftPersona.mutateAsync();
        setReview({ doc: fromPersonaDraft(result.draft, labels()), runId: result.runId });
      } else {
        const result = await draftArtifact.mutateAsync(type);
        setReview({ doc: fromDraft(result.draft, labels()), runId: result.runId });
      }
    } catch {
      // The run panel shows what went wrong.
    }
  };

  const newButton = !readOnly && (
    <Button
      size="sm"
      variant="ghost"
      leadingIcon={Plus}
      disabled={!!review}
      onClick={() => setReview({ doc: emptyDoc(type) })}
    >
      New {word}
    </Button>
  );

  return (
    <>
      <div
        role="region"
        aria-label="Artifacts actions"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-accent-subtle px-4 py-2.5"
      >
        <span className="flex min-w-0 items-center gap-2 type-caption text-fg-secondary">
          <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
          {status.isLoading
            ? 'AI drafts'
            : !aiOn
              ? 'AI is off. Turn it on in Settings to draft artifacts from your research.'
              : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} drafts ${t.article} from your accepted ${type === 'opportunity_map' ? 'opportunities' : 'insights'}. Every line cites what it comes from.`}
        </span>
        {!readOnly && (
          <span className="flex flex-wrap items-center gap-2">
            <Select
              size="sm"
              aria-label="Template"
              value={type}
              disabled={!!review || drafting}
              onChange={(e) => setType(e.target.value as TemplateType)}
              className="w-40"
            >
              {TEMPLATE_LIST.map((tpl) => (
                <option key={tpl.type} value={tpl.type}>
                  {tpl.label}
                </option>
              ))}
            </Select>
            {newButton}
            <Button
              size="sm"
              leadingIcon={Sparkles}
              disabled={!aiOn || atCap || drafting || !!missing || !!review}
              title={missing || undefined}
              isLoading={drafting}
              loadingText="Drafting…"
              onClick={startDraft}
            >
              Draft {word}
            </Button>
          </span>
        )}
      </div>
      <AIRunSteps
        runKey={artifactRunKey(projectId)}
        className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-2xl"
      />

      {review && (
        <ReviewPanel
          projectId={projectId}
          review={review}
          onChange={(doc) => setReview({ ...review, doc })}
          insights={accepted}
          opportunities={acceptedOpps}
          participantLabels={participantLabels}
          isSaving={actions.create.isPending}
          onDiscard={() => setReview(null)}
          onSave={async () => {
            try {
              const id = await actions.create.mutateAsync({
                doc: review.doc,
                fromAI: review.runId ? { runId: review.runId } : undefined,
              });
              setReview(null);
              router.push(ROUTES.artifact(projectId, id));
            } catch {
              // The mutation shows the error.
            }
          }}
        />
      )}

      {artifacts.isLoading ? (
        <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>
      ) : artifacts.isError ? (
        <p className="p-4 type-body-sm text-danger-text">Could not load artifacts.</p>
      ) : list.length === 0 ? (
        !review && (
          <EmptyState
            size="compact"
            icon={Layers}
            title="No artifacts yet"
            description={
              accepted.length === 0
                ? 'Artifacts are built from insights. Accept an insight on the Insights tab first, then draft a persona, journey map, report, summary or opportunity map.'
                : 'Pick a template, then draft it from your research or write it yourself. Every line stays linked to the evidence behind it.'
            }
            action={newButton || undefined}
          />
        )
      ) : (
        <ul role="list" aria-label="Artifacts" className="flex flex-col gap-2 p-4">
          {list.map((a) => (
            <li key={a.id} aria-label={`${ARTIFACT_TYPE_LABELS[a.type]}: ${a.title}`}>
              <Link
                href={ROUTES.artifact(projectId, a.id)}
                className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-4 transition-colors hover:bg-layer-hover focus-ring"
              >
                <ArtifactIcon type={a.type} />
                <span className="min-w-0 flex-1 truncate type-heading-sm text-fg">{a.title}</span>
                <Badge tone="neutral">{ARTIFACT_TYPE_LABELS[a.type]}</Badge>
                <span className="shrink-0 type-caption text-fg-secondary">
                  Updated {formatRelativeDate(a.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ReviewPanel({
  projectId,
  review,
  onChange,
  insights,
  opportunities,
  participantLabels,
  isSaving,
  onDiscard,
  onSave,
}: {
  projectId: string;
  review: { doc: ArtifactDoc; runId?: string };
  onChange: (doc: ArtifactDoc) => void;
  insights: React.ComponentProps<typeof ArtifactEditor>['insights'];
  opportunities: React.ComponentProps<typeof ArtifactEditor>['opportunities'];
  participantLabels: Map<string, string>;
  isSaving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const t = TEMPLATES[review.doc.type];
  return (
    <section
      aria-label={`${t.label} draft`}
      className="flex flex-col gap-4 border-b border-border p-4"
    >
      <Notification
        tone="info"
        title={review.runId ? 'Review the AI draft' : `New ${t.label.toLowerCase()}`}
      >
        {review.runId
          ? 'Every line cites what it comes from. Edit, cite or remove lines, then save. Nothing is saved until you do.'
          : 'Write each line and cite what it comes from. Lines that cite nothing are flagged as unsupported.'}
      </Notification>
      <ArtifactEditor
        projectId={projectId}
        value={review.doc}
        onChange={onChange}
        insights={insights}
        opportunities={opportunities}
        participantLabels={participantLabels}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={isSaving} onClick={onDiscard}>
          Discard
        </Button>
        <Button
          isLoading={isSaving}
          loadingText="Saving…"
          disabled={lineCount(review.doc) === 0 && !review.doc.summary.trim()}
          onClick={onSave}
        >
          Save {t.label.toLowerCase()}
        </Button>
      </div>
    </section>
  );
}

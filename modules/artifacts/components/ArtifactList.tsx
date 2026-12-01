'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus, Sparkles, UserRound } from 'lucide-react';
import { AIRunSteps } from '@/modules/ai/components/AIRunSteps';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { useCurrentUser } from '@/modules/auth';
import { useInsights } from '@/modules/knowledge';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Notification } from '@/shared/components/Notification';
import { ROUTES } from '@/shared/constants/routes';
import { formatRelativeDate } from '@/shared/utils/format';
import { ARTIFACT_TYPE_LABELS, emptyPersona, fromDraft, lineCount } from '../domain/persona.domain';
import {
  personaRunKey,
  useArtifactActions,
  useArtifacts,
  useDraftPersona,
} from '../hooks/use-artifacts';
import type { PersonaDoc } from '../types/artifacts.types';
import { PersonaEditor } from './PersonaEditor';

interface ArtifactListProps {
  projectId: string;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

/**
 * The Artifacts tab (Phase 6b): personas built from the project's knowledge.
 * Resigna Basic (or Claude on the paid plan) drafts one from accepted
 * insights; the draft is reviewed and edited here and nothing is saved until
 * the researcher saves it.
 */
export function ArtifactList({ projectId, participantLabels, readOnly }: ArtifactListProps) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const artifacts = useArtifacts(projectId);
  const insights = useInsights(projectId);
  const draft = useDraftPersona(projectId);
  const actions = useArtifactActions(projectId, user?.id);
  const status = useAIStatus();
  const [review, setReview] = useState<{ doc: PersonaDoc; runId?: string } | null>(null);

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;
  const accepted = (insights.data ?? []).filter((i) => i.validationStatus === 'accepted');
  const list = artifacts.data ?? [];

  const startDraft = async () => {
    try {
      const result = await draft.mutateAsync();
      const quotes = new Map(
        accepted.flatMap((i) =>
          i.supports.map((q) => [
            q.evidenceId,
            {
              text: q.content,
              sourceId: q.sourceId,
              participant: q.participantId
                ? (participantLabels.get(q.participantId) ?? null)
                : null,
            },
          ]),
        ),
      );
      setReview({
        doc: fromDraft(result.draft, {
          insights: new Map(accepted.map((i) => [i.id, i.statement])),
          quotes,
        }),
        runId: result.runId,
      });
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
      onClick={() => setReview({ doc: emptyPersona() })}
    >
      New persona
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
              ? 'AI is off. Turn it on in Settings to draft personas from your insights.'
              : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} drafts a persona from your accepted insights. Every line cites what it comes from.`}
        </span>
        {!readOnly && (
          <span className="flex gap-2">
            {newButton}
            <Button
              size="sm"
              leadingIcon={Sparkles}
              disabled={!aiOn || atCap || draft.isPending || accepted.length === 0 || !!review}
              title={accepted.length === 0 ? 'Accept an insight first' : undefined}
              isLoading={draft.isPending}
              loadingText="Drafting…"
              onClick={startDraft}
            >
              Draft persona
            </Button>
          </span>
        )}
      </div>
      <AIRunSteps
        runKey={personaRunKey(projectId)}
        className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-2xl"
      />

      {review && (
        <section
          aria-label="Persona draft"
          className="flex flex-col gap-4 border-b border-border p-4"
        >
          <Notification tone="info" title={review.runId ? 'Review the AI draft' : 'New persona'}>
            {review.runId
              ? 'Every line cites the insights it comes from. Edit, cite or remove lines, then save. Nothing is saved until you do.'
              : 'Write each line and cite the insights it comes from. Lines that cite nothing are flagged as unsupported.'}
          </Notification>
          <PersonaEditor
            projectId={projectId}
            value={review.doc}
            onChange={(doc) => setReview({ ...review, doc })}
            insights={accepted}
            participantLabels={participantLabels}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={actions.create.isPending}
              onClick={() => setReview(null)}
            >
              Discard
            </Button>
            <Button
              isLoading={actions.create.isPending}
              loadingText="Saving…"
              disabled={lineCount(review.doc) === 0 && !review.doc.summary.trim()}
              onClick={async () => {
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
            >
              Save persona
            </Button>
          </div>
        </section>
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
            title="No personas yet"
            description={
              accepted.length === 0
                ? 'Personas are built from insights. Accept an insight on the Insights tab first, then draft a persona from them.'
                : 'Draft a persona from your accepted insights, or write one yourself. Every line stays linked to the evidence behind it.'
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
                <UserRound size={18} className="shrink-0 text-fg-secondary" aria-hidden="true" />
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

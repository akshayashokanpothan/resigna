import { GOAL_LABELS, METHOD_LABELS } from '../domain/brief.domain';
import type { BriefDraft } from '../types/brief.types';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-fg-secondary">{label}</dt>
      <dd className="text-sm text-fg">{children}</dd>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

/** Read-only view of the filled parts of a brief. Empty parts are left out. */
export function BriefSummary({ draft }: { draft: BriefDraft }) {
  const goal = [
    draft.goalType ? GOAL_LABELS[draft.goalType].label : null,
    draft.goal.trim() || null,
  ]
    .filter(Boolean)
    .join(': ');
  const process = [
    draft.methods.map((m) => METHOD_LABELS[m]).join(', '),
    draft.participantGroups.join(', '),
    draft.timing.trim(),
  ].filter(Boolean);
  return (
    <dl className="flex flex-col gap-4">
      {draft.researchQuestions.length > 0 && (
        <Row label="What we want to understand">
          <List items={draft.researchQuestions} />
        </Row>
      )}
      {draft.decision.trim() && (
        <Row label="Decision it informs">
          {draft.decision}
          {draft.decisionOwner.trim() && (
            <span className="text-fg-secondary"> · {draft.decisionOwner}</span>
          )}
        </Row>
      )}
      {goal && <Row label="Main goal">{goal}</Row>}
      {process.length > 0 && <Row label="Process">{process.join(' · ')}</Row>}
      {draft.hypotheses.length > 0 && (
        <Row label="Starting assumptions">
          <List items={draft.hypotheses.map((h) => h.text)} />
        </Row>
      )}
      {draft.offLimits.length > 0 && (
        <Row label="Off limits">
          <List items={draft.offLimits} />
        </Row>
      )}
      {draft.background.trim() && <Row label="Already known">{draft.background}</Row>}
    </dl>
  );
}

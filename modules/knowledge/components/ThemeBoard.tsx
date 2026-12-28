'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Check,
  CopyPlus,
  Columns3,
  Import,
  List,
  ChevronDown,
  ChevronRight,
  Layers,
  MoreHorizontal,
  Network,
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
  ReviewStateBadge,
  ReviewSummary,
  SuggestionBadge,
} from '@/modules/ai/components/SuggestionRow';
import { useSuggestionView } from '@/stores/suggestion-view.store';
import { AI_ENGINES } from '@/modules/ai/engine';
import { useAIStatus } from '@/modules/ai/hooks/use-ai-status';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { Dialog } from '@/shared/components/Dialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Input } from '@/shared/components/Input';
import { Menu, type MenuItem } from '@/shared/components/Menu';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { OBSERVATION_KIND_LABELS } from '../domain/knowledge.domain';
import { AuthorChip, EvidenceMixBar, useProjectPeople } from '@/modules/collaboration';
import { useObservations } from '../hooks/use-knowledge';
import { themesRunKey, useSuggestThemes, useThemeActions, useThemes } from '../hooks/use-themes';
import type { Observation, Theme, ThemeMember } from '../types/knowledge.types';
import { MiroImportDialog } from '@/modules/integrations/miro/MiroImportDialog';
import { BoardSuggestions } from './BoardSuggestions';
import { RelatedDialog } from './RelatedKnowledge';

interface ThemeBoardProps {
  projectId: string;
  /** Participant id → label (P01…). Its size is the "of M participants" count. */
  participantLabels: Map<string, string>;
  readOnly?: boolean;
}

/** Where a card sits: a theme, or the Unsorted pile. */
type ColumnId = string | null;

const DRAG_TYPE = 'application/x-resigna-observation';

/** A theme someone made as a section on a linked FigJam board (7c), not an AI one. */
const fromFigJam = (t: Theme) => t.origin === 'import';

/** How many people a set of observations rests on, from their evidence. */
function participantsOf(observations: Observation[]) {
  return new Set(
    observations.flatMap((o) => o.evidence.map((e) => e.participantId).filter(Boolean)),
  ) as Set<string>;
}

function countLine(observations: Observation[], totalParticipants: number) {
  const quotes = new Set(observations.flatMap((o) => o.evidence.map((e) => e.evidenceId))).size;
  const people = participantsOf(observations).size;
  return [
    `${observations.length} ${observations.length === 1 ? 'observation' : 'observations'}`,
    `${quotes} ${quotes === 1 ? 'quote' : 'quotes'}`,
    totalParticipants > 0
      ? `${people} of ${totalParticipants} participants`
      : `${people} ${people === 1 ? 'participant' : 'participants'}`,
  ].join(' · ');
}

/**
 * The Themes board (Phase 4b): an affinity map in columns. Unsorted
 * observations sit on the left; each theme is a column with how many
 * observations, quotes and participants it rests on. Cards move by drag and
 * drop or the "Move to" menu. AI themes arrive as suggestions to accept,
 * rename or dismiss.
 */
export function ThemeBoard({ projectId, participantLabels, readOnly }: ThemeBoardProps) {
  const { user } = useCurrentUser();
  const themes = useThemes(projectId);
  const observations = useObservations(projectId);
  const { people: projectPeople } = useProjectPeople(projectId);
  const actions = useThemeActions(projectId, user?.id);
  const suggest = useSuggestThemes(projectId);
  const status = useAIStatus();

  const [naming, setNaming] = useState<{ theme?: Theme } | null>(null);
  const [importingMiro, setImportingMiro] = useState(false);
  const [deleting, setDeleting] = useState<Theme | null>(null);
  const [relatedTo, setRelatedTo] = useState<Theme | null>(null);
  const [dropTarget, setDropTarget] = useState<ColumnId | undefined>(undefined);
  const [view, setView] = useState<'board' | 'list'>('board');
  const suggestionView = useSuggestionView();

  if (themes.isLoading || observations.isLoading) {
    return <p className="p-4 type-body-sm text-fg-secondary">Loading…</p>;
  }
  if (themes.isError || observations.isError) {
    return <p className="p-4 type-body-sm text-danger-text">Could not load themes.</p>;
  }

  const themeList = themes.data ?? [];
  const byId = new Map((observations.data ?? []).map((o) => [o.id, o]));
  const grouped = new Set(themeList.flatMap((t) => t.members.map((m) => m.observationId)));
  const unsorted = (observations.data ?? []).filter((o) => !grouped.has(o.id));
  const suggested = themeList.filter((t) => t.validationStatus === 'suggested');
  const accepted = themeList.filter((t) => t.validationStatus === 'accepted');
  // An observation can sit in several themes; each card names the others.
  const themesOf = new Map<string, Theme[]>();
  for (const t of [...suggested, ...accepted]) {
    for (const m of t.members)
      themesOf.set(m.observationId, [...(themesOf.get(m.observationId) ?? []), t]);
  }
  // Once the board has themes, the AI sorts new observations into them before suggesting new ones.
  const sorting = accepted.length > 0;
  const minUnsorted = sorting ? 1 : 2;
  const total = participantLabels.size;

  const aiOn = status.data?.aiEnabled ?? false;
  const engine = AI_ENGINES[status.data?.plan ?? 'free'];
  const atCap =
    status.data?.plan === 'paid' && !!status.data && status.data.spend >= status.data.monthlyCapUsd;

  const move = (observationId: string, from: ColumnId, to: ColumnId) =>
    actions.move.mutate({ observationId, from, to });

  const toolbar = (
    <div
      role="region"
      aria-label="Themes actions"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-accent-subtle px-4 py-2.5"
    >
      {/* One row with the buttons: the sentence shortens instead of pushing them to a second line. */}
      <span className="flex min-w-0 flex-1 basis-56 items-center gap-2 type-caption text-fg-secondary">
        <Sparkles size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
        <span className="truncate">
          {status.isLoading
            ? 'AI suggestions'
            : !aiOn
              ? 'AI is off. Turn it on in Settings to get theme suggestions.'
              : `${engine.name}${status.data?.plan === 'free' ? ' (free)' : ''} ${
                  sorting
                    ? 'sorts new observations into your themes, or suggests new ones.'
                    : 'groups unsorted observations that share tags or words.'
                }`}
        </span>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="View"
          className="flex rounded-control border border-border bg-surface p-0.5"
        >
          {(
            [
              { id: 'board', label: 'Board', icon: Columns3 },
              { id: 'list', label: 'List', icon: List },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-xs px-2 type-label focus-ring',
                view === v.id ? 'bg-layer-selected text-fg' : 'text-fg-secondary hover:text-fg',
              )}
            >
              <v.icon size={14} aria-hidden="true" />
              {v.label}
            </button>
          ))}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              leadingIcon={Sparkles}
              disabled={!aiOn || atCap || suggest.isPending || unsorted.length < minUnsorted}
              title={
                unsorted.length >= minUnsorted
                  ? undefined
                  : sorting
                    ? 'All observations are in a theme'
                    : 'Needs at least two unsorted observations'
              }
              isLoading={suggest.isPending}
              loadingText={sorting ? 'Sorting…' : 'Grouping…'}
              onClick={() => suggest.mutate({ sorting })}
            >
              {sorting
                ? unsorted.length > 0
                  ? `Sort new observations (${unsorted.length})`
                  : 'All observations are in a theme'
                : 'Suggest themes'}
            </Button>
            <Button size="sm" variant="secondary" leadingIcon={Plus} onClick={() => setNaming({})}>
              New theme
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={Import}
              onClick={() => setImportingMiro(true)}
            >
              Import from Miro
            </Button>
            <MiroImportDialog
              projectId={projectId}
              open={importingMiro}
              onClose={() => setImportingMiro(false)}
            />
          </div>
        )}
      </div>
    </div>
  );

  const boardPanel = (
    <BoardSuggestions
      projectId={projectId}
      themes={themeList}
      readOnly={readOnly}
      reviewing={actions.reviewBoard.isPending}
      onReview={(args) => actions.reviewBoard.mutate(args)}
    />
  );

  if ((observations.data ?? []).length === 0 && themeList.length === 0) {
    return (
      <>
        {toolbar}
        <AIRunSteps
          runKey={themesRunKey(projectId)}
          className="mx-auto mt-3 mb-0 w-[calc(100%-1.5rem)] max-w-2xl"
        />
        {boardPanel}
        <EmptyState
          size="compact"
          icon={Layers}
          title="No observations to group yet"
          description="Themes group observations that share a pattern. Add or accept observations on your sources first."
        />
      </>
    );
  }

  const columnProps = (id: ColumnId) =>
    readOnly
      ? {}
      : {
          onDragOver: (e: React.DragEvent) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dropTarget !== id) setDropTarget(id);
          },
          onDragLeave: (e: React.DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(undefined);
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            setDropTarget(undefined);
            const raw = e.dataTransfer.getData(DRAG_TYPE);
            if (!raw) return;
            const { observationId, from } = JSON.parse(raw) as {
              observationId: string;
              from: ColumnId;
            };
            const target = themeList.find((t) => t.id === id);
            if (target?.members.some((m) => m.observationId === observationId)) return;
            move(observationId, from, id);
          },
        };

  const renderCards = (list: Observation[], column: ColumnId, theme?: Theme) => (
    <ul role="list" className="flex flex-col gap-2 p-2">
      {list.map((o) => (
        <ThemeCard
          key={o.id}
          projectId={projectId}
          observation={o}
          column={column}
          participantLabels={participantLabels}
          readOnly={readOnly}
          suggestion={
            theme?.validationStatus === 'accepted'
              ? theme.members.find(
                  (m) => m.observationId === o.id && m.validationStatus === 'suggested',
                )
              : undefined
          }
          alsoIn={(themesOf.get(o.id) ?? []).filter((t) => t.id !== column).map((t) => t.name)}
          reviewing={actions.reviewMember.isPending}
          onReview={(accept) =>
            theme && actions.reviewMember.mutate({ themeId: theme.id, observationId: o.id, accept })
          }
          moveItems={[
            ...accepted
              .concat(suggested)
              .filter((t) => t.id !== column && !t.members.some((m) => m.observationId === o.id))
              .flatMap<MenuItem>((t) => [
                {
                  id: t.id,
                  label: `${column ? 'Move' : 'Add'} to “${t.name}”`,
                  icon: ArrowRightLeft,
                  onSelect: () => move(o.id, column, t.id),
                },
                // In a theme already: it can sit in this one too (an observation can be in several).
                ...(column
                  ? [
                      {
                        id: `also-${t.id}`,
                        label: `Also add to “${t.name}”`,
                        icon: CopyPlus,
                        onSelect: () => move(o.id, null, t.id),
                      },
                    ]
                  : []),
              ]),
            ...(column
              ? [
                  {
                    id: 'remove',
                    label: 'Remove from this theme',
                    icon: X,
                    onSelect: () => move(o.id, column, null),
                  },
                ]
              : []),
          ]}
        />
      ))}
      {list.length === 0 && (
        <li className="rounded-control border border-dashed border-border px-3 py-6 text-center type-caption text-fg-muted">
          {readOnly ? 'Empty' : 'Drag observations here'}
        </li>
      )}
    </ul>
  );

  const membersOf = (t: Theme) =>
    t.members.map((m) => byId.get(m.observationId)).filter((o): o is Observation => !!o);

  return (
    <>
      {toolbar}
      <div>
        <AIRunSteps
          runKey={themesRunKey(projectId)}
          className="mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-2xl"
        />
        {boardPanel}
      </div>
      {suggested.length + accepted.length > 0 && (
        <div className="border-b border-border px-4 py-2">
          <ReviewSummary noun="theme" accepted={accepted.length} suggested={suggested.length} />
        </div>
      )}
      {view === 'list' ? (
        <ThemeListView
          projectId={projectId}
          themes={[...suggested, ...accepted]}
          unsorted={unsorted}
          membersOf={membersOf}
          themesOf={themesOf}
          totalParticipants={total}
          participantLabels={participantLabels}
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto p-3" data-testid="theme-board">
          <section
            aria-label="Unsorted observations"
            className={cn(
              'flex w-72 shrink-0 flex-col rounded-card border border-border bg-surface',
              dropTarget === null && 'ring-2 ring-accent',
            )}
            {...columnProps(null)}
          >
            <header className="border-b border-border px-3 py-2.5">
              <h3 className="type-label text-fg">Unsorted</h3>
              <p className="type-caption text-fg-secondary">{countLine(unsorted, total)}</p>
            </header>
            {renderCards(unsorted, null)}
          </section>

          {[...suggested, ...accepted].map((t) => {
            const members = membersOf(t);
            const isSuggestion = t.validationStatus === 'suggested';
            // Observations AI suggested into an accepted theme count once someone adds them.
            const pendingIds = new Set(
              t.members
                .filter((m) => m.validationStatus === 'suggested')
                .map((m) => m.observationId),
            );
            return (
              <section
                key={t.id}
                id={`theme-${t.id}`}
                aria-label={`Theme: ${t.name}`}
                className={cn(
                  'flex w-72 shrink-0 flex-col rounded-card border bg-surface',
                  isSuggestion ? 'border-accent-border border-dashed' : 'border-border',
                  dropTarget === t.id && 'ring-2 ring-accent',
                )}
                {...columnProps(t.id)}
              >
                <header className="flex flex-col gap-1.5 border-b border-border px-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="type-label text-fg">{t.name}</h3>
                      <div className="my-1">
                        <ReviewStateBadge state={isSuggestion ? 'suggested' : 'accepted'} />
                      </div>
                      <p className="type-caption text-fg-secondary">
                        {countLine(
                          isSuggestion ? members : members.filter((o) => !pendingIds.has(o.id)),
                          total,
                        )}
                        {!isSuggestion && pendingIds.size > 0 && (
                          <span className="text-accent-text"> · {pendingIds.size} suggested</span>
                        )}
                      </p>
                      {projectPeople.length > 1 && (
                        <div className="mt-1.5 flex flex-col gap-1.5">
                          <AuthorChip
                            projectId={projectId}
                            createdBy={t.createdBy}
                            origin={t.origin}
                            verb="made this theme"
                          />
                          <EvidenceMixBar projectId={projectId} items={members} />
                        </div>
                      )}
                    </div>
                    {!readOnly && (
                      <Menu
                        label={`Actions for theme ${t.name}`}
                        align="end"
                        items={[
                          {
                            id: 'rename',
                            label: 'Rename',
                            icon: Pencil,
                            onSelect: () => setNaming({ theme: t }),
                          },
                          ...(isSuggestion
                            ? []
                            : [
                                {
                                  id: 'related',
                                  label: 'Related elsewhere',
                                  icon: Network,
                                  onSelect: () => setRelatedTo(t),
                                },
                              ]),
                          {
                            id: 'delete',
                            label: 'Delete theme',
                            icon: Trash2,
                            destructive: true,
                            onSelect: () => setDeleting(t),
                          },
                        ]}
                        trigger={(props) => (
                          <IconButton
                            {...props}
                            icon={MoreHorizontal}
                            size="sm"
                            label={`Actions for theme ${t.name}`}
                            tooltipSide="left"
                          />
                        )}
                      />
                    )}
                  </div>
                  {isSuggestion && suggestionView === 'grid' && (
                    <div className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5">
                        {fromFigJam(t) ? (
                          <Badge tone="accent">From a board</Badge>
                        ) : (
                          <SuggestionBadge />
                        )}
                      </span>
                      {t.aiRationale && (
                        <p className="type-caption text-fg-secondary">{t.aiRationale}</p>
                      )}
                      {!readOnly && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            leadingIcon={Check}
                            disabled={actions.review.isPending}
                            onClick={() => actions.review.mutate({ id: t.id, accept: true })}
                          >
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            leadingIcon={X}
                            disabled={actions.review.isPending}
                            onClick={() => actions.review.mutate({ id: t.id, accept: false })}
                          >
                            Dismiss
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {isSuggestion && suggestionView === 'list' && (
                    <div className="flex min-w-0 items-center gap-1.5">
                      {fromFigJam(t) ? (
                        <AITag title="Made on a FigJam or Miro board">Board</AITag>
                      ) : (
                        <AITag />
                      )}
                      <span
                        className="min-w-0 flex-1 truncate type-caption text-fg-secondary"
                        title={t.aiRationale ?? undefined}
                      >
                        {t.aiRationale}
                      </span>
                      {!readOnly && (
                        <>
                          <IconButton
                            icon={Check}
                            size="sm"
                            variant="primary"
                            label="Accept"
                            disabled={actions.review.isPending}
                            onClick={() => actions.review.mutate({ id: t.id, accept: true })}
                          />
                          <IconButton
                            icon={X}
                            size="sm"
                            label="Dismiss"
                            tooltipSide="left"
                            disabled={actions.review.isPending}
                            onClick={() => actions.review.mutate({ id: t.id, accept: false })}
                          />
                        </>
                      )}
                    </div>
                  )}
                </header>
                {renderCards(members, t.id, t)}
              </section>
            );
          })}
        </div>
      )}

      <RelatedDialog
        open={!!relatedTo}
        onClose={() => setRelatedTo(null)}
        kind="theme"
        id={relatedTo?.id ?? ''}
        name={relatedTo?.name ?? ''}
        projectId={projectId}
      />
      <ThemeNameDialog
        open={!!naming}
        theme={naming?.theme}
        isPending={actions.create.isPending || actions.rename.isPending}
        onClose={() => setNaming(null)}
        onSave={async (name) => {
          if (naming?.theme) await actions.rename.mutateAsync({ id: naming.theme.id, name });
          else await actions.create.mutateAsync({ name });
        }}
      />
      <ConfirmDeleteDialog
        open={!!deleting}
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="Its observations and their evidence stay; they go back to Unsorted."
        confirmLabel="Delete theme"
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

function ThemeCard({
  projectId,
  observation: o,
  column,
  participantLabels,
  readOnly,
  moveItems,
  suggestion,
  alsoIn = [],
  reviewing,
  onReview,
}: {
  projectId: string;
  observation: Observation;
  column: ColumnId;
  participantLabels: Map<string, string>;
  readOnly?: boolean;
  moveItems: MenuItem[];
  /** Set when AI suggested this observation for an accepted theme and nobody has reviewed it. */
  suggestion?: ThemeMember;
  /** Names of the other themes this observation sits in. */
  alsoIn?: string[];
  reviewing?: boolean;
  onReview?: (accept: boolean) => void;
}) {
  const suggestionView = useSuggestionView();
  const [open, setOpen] = useState(false);
  const people = [...participantsOf([o])]
    .map((id) => participantLabels.get(id))
    .filter(Boolean)
    .sort();
  return (
    <li
      draggable={!readOnly}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ observationId: o.id, from: column }));
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={cn(
        'flex flex-col gap-1.5 rounded-control border bg-surface-raised px-3 py-2 shadow-raised',
        suggestion ? 'border-dashed border-accent-border' : 'border-border',
        !readOnly && 'cursor-grab active:cursor-grabbing',
      )}
    >
      {suggestion &&
        (suggestionView === 'list' ? (
          <div className="flex min-w-0 items-center gap-1.5" data-testid="theme-member-suggestion">
            <AITag />
            {suggestion.aiRationale && (
              <span
                className="min-w-0 flex-1 truncate type-caption text-fg-secondary"
                title={suggestion.aiRationale}
              >
                {suggestion.aiRationale}
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5" data-testid="theme-member-suggestion">
            <span>
              <SuggestionBadge />
            </span>
            {suggestion.aiRationale && (
              <p className="type-caption text-fg-secondary">{suggestion.aiRationale}</p>
            )}
          </div>
        ))}
      <div className="flex items-start gap-1">
        <p className="min-w-0 flex-1 type-body-sm text-fg">{o.content}</p>
        {!readOnly && moveItems.length > 0 && (
          <Menu
            label="Move observation"
            align="end"
            items={moveItems}
            trigger={(props) => (
              <IconButton
                {...props}
                icon={ArrowRightLeft}
                size="sm"
                label="Move observation"
                tooltipSide="left"
              />
            )}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 type-caption text-fg-muted">
        {o.kind && <Badge tone="neutral">{OBSERVATION_KIND_LABELS[o.kind]}</Badge>}
        {people.length > 0 && <span>{people.join(', ')}</span>}
      </div>
      {alsoIn.length > 0 && (
        <p className="type-caption text-fg-muted">
          Also in {alsoIn.map((n) => `“${n}”`).join(', ')}
        </p>
      )}
      {o.evidence.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-1 self-start rounded-xs type-caption text-accent-text hover:underline focus-ring"
          >
            {open ? (
              <ChevronDown size={12} aria-hidden="true" />
            ) : (
              <ChevronRight size={12} aria-hidden="true" />
            )}
            {o.evidence.length} {o.evidence.length === 1 ? 'quote' : 'quotes'}
          </button>
          {open && (
            <ul className="flex flex-col gap-1.5 border-l-2 border-border pl-2" aria-label="Quotes">
              {o.evidence.map((e) => (
                <li key={e.linkId}>
                  <Link
                    href={ROUTES.source(projectId, e.sourceId, e.evidenceId)}
                    className="block rounded-xs type-caption text-fg-secondary hover:text-fg focus-ring"
                  >
                    <span className="line-clamp-3">“{e.content}”</span>
                    <span className="text-fg-muted">
                      {e.participantId && participantLabels.get(e.participantId)
                        ? `${participantLabels.get(e.participantId)} · `
                        : ''}
                      {e.sourceTitle}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {suggestion && !readOnly && onReview && (
        <div className="flex gap-2 pt-0.5">
          <Button size="sm" leadingIcon={Check} disabled={reviewing} onClick={() => onReview(true)}>
            Add to theme
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={X}
            disabled={reviewing}
            onClick={() => onReview(false)}
          >
            Dismiss
          </Button>
        </div>
      )}
    </li>
  );
}

function ThemeNameDialog({
  open,
  theme,
  isPending,
  onClose,
  onSave,
}: {
  open: boolean;
  theme?: Theme;
  isPending: boolean;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={theme ? 'Rename theme' : 'New theme'}
      description="A few plain words that describe the pattern."
    >
      {open && (
        <ThemeNameForm
          key={theme?.id ?? 'new'}
          initial={theme?.name ?? ''}
          submitLabel={theme ? 'Save name' : 'Add theme'}
          isPending={isPending}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}

function ThemeNameForm({
  initial,
  submitLabel,
  isPending,
  onClose,
  onSave,
}: {
  initial: string;
  submitLabel: string;
  isPending: boolean;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (!value) return setError('Give the theme a name');
    if (value.length > 200) return setError('Keep it to 200 characters or fewer');
    try {
      await onSave(value);
      onClose();
    } catch {
      // The mutation shows the error.
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="theme-name" label="Theme name" error={error ?? undefined}>
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Unsure a booking went through"
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/**
 * The same themes as a list: each theme with its counts and observations,
 * then Unsorted. Easier to scan and read aloud than columns; edits stay on
 * the board.
 */
function ThemeListView({
  projectId,
  themes,
  unsorted,
  membersOf,
  themesOf,
  totalParticipants,
  participantLabels,
}: {
  projectId: string;
  themes: Theme[];
  unsorted: Observation[];
  membersOf: (t: Theme) => Observation[];
  themesOf: Map<string, Theme[]>;
  totalParticipants: number;
  participantLabels: Map<string, string>;
}) {
  const row = (o: Observation, current: string | null) => {
    const people = [...participantsOf([o])]
      .map((id) => participantLabels.get(id))
      .filter(Boolean)
      .sort();
    const others = (themesOf.get(o.id) ?? []).filter((t) => t.id !== current);
    const quote = o.evidence[0];
    return (
      <li key={o.id} className="flex flex-col gap-1 px-4 py-2.5">
        <p className="type-body-sm text-fg">{o.content}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 type-caption text-fg-muted">
          {o.kind && <Badge tone="neutral">{OBSERVATION_KIND_LABELS[o.kind]}</Badge>}
          {people.length > 0 && <span>{people.join(', ')}</span>}
          {o.evidence.length > 0 && quote && (
            <Link
              href={ROUTES.source(projectId, quote.sourceId, quote.evidenceId)}
              className="rounded-xs text-accent-text hover:underline focus-ring"
            >
              {o.evidence.length} {o.evidence.length === 1 ? 'quote' : 'quotes'}
            </Link>
          )}
          {others.length > 0 && <span>Also in {others.map((t) => `“${t.name}”`).join(', ')}</span>}
        </div>
      </li>
    );
  };
  const block = (
    key: string,
    title: string,
    list: Observation[],
    current: string | null,
    suggestion?: 'AI suggestion' | 'From a board',
  ) => (
    <section
      key={key}
      aria-label={current ? `Theme: ${title}` : 'Unsorted observations'}
      className="rounded-card border border-border bg-surface"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border px-4 py-2.5">
        <h3 className="type-label text-fg">{title}</h3>
        {current && <ReviewStateBadge state={suggestion ? 'suggested' : 'accepted'} />}
        {suggestion === 'From a board' ? (
          <Badge tone="accent">{suggestion}</Badge>
        ) : (
          suggestion && <SuggestionBadge />
        )}
        <p className="type-caption text-fg-secondary">{countLine(list, totalParticipants)}</p>
      </header>
      {list.length === 0 ? (
        <p className="px-4 py-3 type-caption text-fg-muted">No observations</p>
      ) : (
        <ul role="list" className="divide-y divide-border">
          {list.map((o) => row(o, current))}
        </ul>
      )}
    </section>
  );
  return (
    <div className="flex flex-col gap-3 p-3" data-testid="theme-list">
      {themes.map((t) =>
        block(
          t.id,
          t.name,
          t.validationStatus === 'accepted'
            ? membersOf(t).filter((o) =>
                t.members.some(
                  (m) => m.observationId === o.id && m.validationStatus === 'accepted',
                ),
              )
            : membersOf(t),
          t.id,
          t.validationStatus !== 'suggested'
            ? undefined
            : fromFigJam(t)
              ? 'From a board'
              : 'AI suggestion',
        ),
      )}
      {block('unsorted', 'Unsorted', unsorted, null)}
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FilePlus2, Plus, ShieldCheck, UserPlus } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Skeleton } from '@/shared/components/Skeleton';
import { Tabs } from '@/shared/components/Tabs';
import { ROUTES } from '@/shared/constants/routes';
import {
  DecisionList,
  InsightList,
  OpportunityList,
  ObservationList,
  PatternCards,
  ThemeBoard,
  useDecisions,
  useInsights,
  useObservations,
  useOpportunities,
  useThemes,
} from '@/modules/knowledge';
import { ArtifactList, useArtifacts } from '@/modules/artifacts';
import { FindingsList, useFindingsPages } from '@/modules/findings';
import { nextParticipantLabel } from '../domain/research.domain';
import { useParticipants, useSources, useStudies } from '../hooks/use-research';
import type { Participant } from '../types/research.types';
import { AddSourceDialog } from './AddSourceDialog';
import { ParticipantFormDialog } from './ParticipantFormDialog';
import { ParticipantList } from './ParticipantList';
import { PurgeParticipantDialog } from './PurgeParticipantDialog';
import { SourceList } from './SourceList';
import { StudyFormDialog } from './StudyFormDialog';
import { StudyList } from './StudyList';
import { PanelTab } from '@/modules/panel';

const TAB_IDS = [
  'overview',
  'studies',
  'sources',
  'participants',
  'panel',
  'observations',
  'themes',
  'insights',
  'opportunities',
  'decisions',
  'artifacts',
  'findings',
] as const;
type TabId = (typeof TAB_IDS)[number];

interface ProjectResearchProps {
  projectId: string;
  /** Archived projects are read-only. */
  readOnly?: boolean;
  /**
   * The project's Overview tab. When given, it is the first and default tab. Gets the
   * "New study" action so its empty state can start the first study.
   */
  overview?: (actions: { newStudy?: () => void }) => React.ReactNode;
}

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col">
      <span className="sr-only">Loading</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex h-11 items-center gap-3 border-b border-border px-4">
          <Skeleton className="size-4 rounded-xs" />
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="ml-auto h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

function SectionHeader({
  description,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <p className="border-b border-border px-4 py-2 text-xs text-fg-secondary">{description}</p>
  );
}

/** The research inside a project: studies, sources and participants. */
export function ProjectResearch({ projectId, readOnly = false, overview }: ProjectResearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get('tab');
  const fallback: TabId = overview ? 'overview' : 'studies';
  const tab: TabId =
    TAB_IDS.includes(requested as TabId) && (requested !== 'overview' || overview)
      ? (requested as TabId)
      : fallback;

  const studies = useStudies(projectId);
  const sources = useSources(projectId);
  const participants = useParticipants(projectId);
  const observations = useObservations(projectId);
  const themes = useThemes(projectId);
  const insights = useInsights(projectId);
  const opportunities = useOpportunities(projectId);
  const decisions = useDecisions(projectId);
  const artifacts = useArtifacts(projectId);
  const findingsPages = useFindingsPages(projectId);

  // A link to a card ("#theme-…", "#insight-…", "#opportunity-…", "#decision-…") scrolls to it
  // once it has loaded.
  const loaded =
    themes.isSuccess && insights.isSuccess && opportunities.isSuccess && decisions.isSuccess;
  useEffect(() => {
    if (!loaded || !/^#(theme|insight|opportunity|decision)-/.test(window.location.hash)) return;
    const el = document.getElementById(window.location.hash.slice(1));
    if (!el) return;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    el.classList.add('ring-2', 'ring-accent');
    const t = window.setTimeout(() => el.classList.remove('ring-2', 'ring-accent'), 2400);
    return () => window.clearTimeout(t);
  }, [loaded, tab]);

  const [isStudyOpen, setStudyOpen] = useState(false);
  const [isSourceOpen, setSourceOpen] = useState(false);
  const [participantDialog, setParticipantDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; participant: Participant } | null
  >(null);
  const [purging, setPurging] = useState<Participant | null>(null);

  const setTab = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', id);
    // The native History API updates useSearchParams without a server round trip, so a tab
    // switch is instant. router.replace would refetch the route from the server on every click.
    window.history.replaceState(null, '', `${pathname}?${params.toString()}`);
  };

  const studyList = studies.data ?? [];
  const sourceList = sources.data ?? [];
  const participantList = participants.data ?? [];
  const isLoading = studies.isLoading || sources.isLoading || participants.isLoading;
  const isError = studies.isError || sources.isError || participants.isError;
  const retry = () => {
    void studies.refetch();
    void sources.refetch();
    void participants.refetch();
  };

  const newStudyButton = !readOnly && (
    <Button size="sm" variant="ghost" leadingIcon={Plus} onClick={() => setStudyOpen(true)}>
      New study
    </Button>
  );
  const addSourceButton = !readOnly && (
    <Button
      size="sm"
      variant="ghost"
      leadingIcon={FilePlus2}
      data-tour="sources-add"
      onClick={() => setSourceOpen(true)}
      disabled={studyList.length === 0}
      title={studyList.length === 0 ? 'Create a study first' : undefined}
    >
      Add source
    </Button>
  );
  const addParticipantButton = !readOnly && (
    <Button
      size="sm"
      variant="ghost"
      leadingIcon={UserPlus}
      onClick={() => setParticipantDialog({ mode: 'create' })}
    >
      Add participant
    </Button>
  );

  return (
    <>
      <Tabs
        label="Project views"
        variant="pill"
        className="flex flex-1 flex-col"
        listClassName="px-4"
        panelClassName="flex flex-1 flex-col"
        value={tab}
        onValueChange={setTab}
        toolbar={
          tab === 'studies' && studyList.length > 0
            ? newStudyButton
            : tab === 'sources' && sourceList.length > 0
              ? addSourceButton
              : tab === 'participants' && participantList.length > 0
                ? addParticipantButton
                : undefined
        }
        items={[
          ...(overview ? [{ id: 'overview', label: 'Overview' }] : []),
          { id: 'studies', label: 'Studies', count: studies.data?.length },
          { id: 'sources', label: 'Sources', count: sources.data?.length },
          { id: 'participants', label: 'Participants', count: participants.data?.length },
          ...(readOnly ? [] : [{ id: 'panel', label: 'Panel' }]),
          { id: 'observations', label: 'Observations', count: observations.data?.length },
          {
            id: 'themes',
            label: 'Themes',
            count: themes.data?.filter((t) => t.validationStatus === 'accepted').length,
          },
          {
            id: 'insights',
            label: 'Insights',
            count: insights.data?.filter((i) => i.validationStatus === 'accepted').length,
          },
          {
            id: 'opportunities',
            label: 'Opportunities',
            count: opportunities.data?.filter((o) => o.validationStatus === 'accepted').length,
          },
          { id: 'decisions', label: 'Decisions', count: decisions.data?.length },
          { id: 'artifacts', label: 'Artifacts', count: artifacts.data?.length },
          { id: 'findings', label: 'Findings', count: findingsPages.data?.length },
        ]}
      >
        {(selected) => (
          <div className="flex flex-1 flex-col">
            {selected === 'overview' &&
              overview?.({ newStudy: readOnly ? undefined : () => setStudyOpen(true) })}
            {selected === 'studies' && (
              <>
                <SectionHeader
                  title="Studies"
                  description="Each study is one round of research, with its goal, questions and methods."
                />
                {isLoading ? (
                  <ListSkeleton />
                ) : isError ? (
                  <NetworkError onRetry={retry} />
                ) : studyList.length === 0 ? (
                  <EmptyState
                    illustration="no-research"
                    title="Start with a study"
                    description="Describe what you want to learn: the goal, the questions and how you'll find out. Then add interviews, notes and documents to it."
                    action={newStudyButton || undefined}
                  />
                ) : (
                  <StudyList studies={studyList} sources={sourceList} />
                )}
              </>
            )}

            {selected === 'sources' && (
              <>
                <SectionHeader
                  title="Sources"
                  description="Original research: transcripts, notes and documents. Kept exactly as added."
                />
                {isLoading ? (
                  <ListSkeleton />
                ) : isError ? (
                  <NetworkError onRetry={retry} />
                ) : sourceList.length === 0 ? (
                  <EmptyState
                    illustration="no-files"
                    title="No sources yet"
                    description={
                      studyList.length === 0
                        ? 'Sources belong to a study. Create a study first, then paste a transcript or upload a file.'
                        : 'Paste an interview transcript or upload notes and documents.'
                    }
                    action={
                      readOnly
                        ? undefined
                        : studyList.length === 0
                          ? newStudyButton
                          : addSourceButton
                    }
                  />
                ) : (
                  <SourceList
                    sources={sourceList}
                    participants={participantList}
                    studies={studyList}
                    readOnly={readOnly}
                  />
                )}
              </>
            )}

            {selected === 'participants' && (
              <>
                <SectionHeader
                  title="Participants"
                  description="Pseudonymous people in your research, with their consent."
                />
                <div className="flex items-start gap-2 border-b border-border bg-surface-raised px-4 py-2.5 type-caption text-fg-secondary">
                  <ShieldCheck
                    size={14}
                    className="mt-px shrink-0 text-success-text"
                    aria-hidden="true"
                  />
                  <span>
                    Use codes, not names. When someone withdraws consent, mark it here; you can
                    delete them with all their data at any time.
                  </span>
                </div>
                {isLoading ? (
                  <ListSkeleton />
                ) : isError ? (
                  <NetworkError onRetry={retry} />
                ) : participantList.length === 0 ? (
                  <EmptyState
                    icon={UserPlus}
                    title="No participants yet"
                    description="Add the people you research as codes such as P01, record their consent, and link them to their sources."
                    action={addParticipantButton || undefined}
                  />
                ) : (
                  <ParticipantList
                    projectId={projectId}
                    participants={participantList}
                    sources={sourceList}
                    onEdit={(participant) => setParticipantDialog({ mode: 'edit', participant })}
                    onPurge={setPurging}
                  />
                )}
              </>
            )}

            {selected === 'panel' && !readOnly && <PanelTab projectId={projectId} />}

            {selected === 'observations' && (
              <>
                <SectionHeader
                  title="Observations"
                  description="What you noticed in the data, each linked to the evidence it rests on. Not insights yet."
                />
                <ObservationList
                  projectId={projectId}
                  participantLabels={new Map(participantList.map((p) => [p.id, p.label]))}
                  readOnly={readOnly}
                />
              </>
            )}

            {selected === 'insights' && (
              <>
                <SectionHeader
                  title="Insights"
                  description="Findings drafted from your themes, each with how sure it is and the quotes for and against it."
                />
                <InsightList
                  projectId={projectId}
                  participantLabels={new Map(participantList.map((p) => [p.id, p.label]))}
                  readOnly={readOnly}
                />
              </>
            )}

            {selected === 'opportunities' && (
              <>
                <SectionHeader
                  title="Opportunities"
                  description="Problems worth solving, framed as “How might we…” questions, each linked to the insights behind it."
                />
                <OpportunityList projectId={projectId} readOnly={readOnly} />
              </>
            )}

            {selected === 'decisions' && (
              <>
                <SectionHeader
                  title="Decisions"
                  description="What the team decided, and the insights and opportunities each decision rests on."
                />
                <DecisionList projectId={projectId} readOnly={readOnly} />
              </>
            )}

            {selected === 'artifacts' && (
              <>
                <SectionHeader
                  title="Artifacts"
                  description="Personas, journey maps, reports and more, built from your insights. Every line cites the evidence it rests on, and each save keeps a version."
                />
                <ArtifactList
                  projectId={projectId}
                  participantLabels={new Map(participantList.map((p) => [p.id, p.label]))}
                  readOnly={readOnly}
                />
              </>
            )}

            {selected === 'findings' && (
              <>
                <SectionHeader
                  title="Findings"
                  description="Clean pages for product, design and leadership: your accepted insights, opportunities and decisions with the quotes behind them. Share by link, no seat needed."
                />
                <FindingsList projectId={projectId} readOnly={readOnly} />
              </>
            )}

            {selected === 'themes' && (
              <>
                <SectionHeader
                  title="Themes"
                  description="Patterns that several observations share. Each theme shows how many people it rests on."
                />
                <PatternCards
                  projectId={projectId}
                  participantLabels={new Map(participantList.map((p) => [p.id, p.label]))}
                  readOnly={readOnly}
                />
                <ThemeBoard
                  projectId={projectId}
                  participantLabels={new Map(participantList.map((p) => [p.id, p.label]))}
                  readOnly={readOnly}
                />
              </>
            )}
          </div>
        )}
      </Tabs>

      <StudyFormDialog
        projectId={projectId}
        open={isStudyOpen}
        onClose={() => setStudyOpen(false)}
        onSaved={(study) => router.push(ROUTES.study(projectId, study.id))}
      />
      <AddSourceDialog
        projectId={projectId}
        open={isSourceOpen}
        onClose={() => setSourceOpen(false)}
        studies={studyList}
        participants={participantList}
      />
      <ParticipantFormDialog
        projectId={projectId}
        open={!!participantDialog}
        onClose={() => setParticipantDialog(null)}
        participant={participantDialog?.mode === 'edit' ? participantDialog.participant : undefined}
        suggestedLabel={nextParticipantLabel(participantList.map((p) => p.label))}
      />
      <PurgeParticipantDialog
        projectId={projectId}
        participant={purging}
        sourceCount={purging ? sourceList.filter((s) => s.participantId === purging.id).length : 0}
        onClose={() => setPurging(null)}
      />
    </>
  );
}

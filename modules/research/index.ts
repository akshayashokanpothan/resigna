// modules/research/index.ts — Public API
export type {
  Study,
  Participant,
  ResearchSource,
  ResearchSourceSummary,
  ConsentStatus,
  SourceType,
  SourceNote,
  StudyMethod,
  StudyStatus,
} from './types/research.types';
export type { ResearchRepository } from './repositories/research.repository';
export { researchService } from './services/research.service';
export {
  useProjectResearchCounts,
  useStudies,
  useStudy,
  useParticipants,
  useSources,
  useSource,
  useSourceNotes,
  useResearchSearch,
  usePrefetchProjectResearch,
  usePrefetchStudy,
  usePrefetchSource,
} from './hooks/use-research';
export { ProjectResearch } from './components/ProjectResearch';
export { StudyDetail } from './components/StudyDetail';
export { SourceDetail } from './components/SourceDetail';
export { ParticipantProfile } from './components/ParticipantProfile';
export { ResearchSearch } from './components/ResearchSearch';

/**
 * Research workspace types (Knowledge Model layer 1, Collect).
 * Mirrors supabase/migrations/0007_create_studies_and_sources.sql.
 */

export const STUDY_METHODS = [
  'interview',
  'survey',
  'usability_test',
  'observation',
  'diary',
  'desk_research',
  'other',
] as const;
export type StudyMethod = (typeof STUDY_METHODS)[number];

export const STUDY_STATUSES = ['planned', 'active', 'completed', 'archived'] as const;
export type StudyStatus = (typeof STUDY_STATUSES)[number];

export const CONSENT_STATUSES = ['pending', 'granted', 'limited', 'withdrawn'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

export const SOURCE_TYPES = [
  'interview_transcript',
  'recording',
  'document',
  'notes',
  'survey_response',
  'feedback',
  'support_ticket',
  'spreadsheet',
  'observation',
  'other',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export type SourceInputMethod = 'file' | 'paste' | 'import';
export type SourceStatus = 'pending' | 'extracting' | 'normalizing' | 'ready' | 'failed';

export interface Study {
  id: string;
  projectId: string;
  title: string;
  goal: string | null;
  researchQuestions: string[];
  methods: StudyMethod[];
  status: StudyStatus;
  startsOn: string | null;
  endsOn: string | null;
  /** AI may use evidence from limited-consent participants in this study (decision AI6). */
  aiIncludeLimitedConsent: boolean;
  /** AI may use this study's sources marked sensitive. */
  aiIncludeSensitiveSources: boolean;
  /** AI may read researcher notes attached to this study's sources. */
  aiIncludeResearcherNotes: boolean;
  /** The study uses the project brief as AI context (default). Off: it stands on its own goal and questions. */
  useProjectBrief: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyInput {
  title: string;
  goal: string | null;
  researchQuestions: string[];
  methods: StudyMethod[];
  status: StudyStatus;
  startsOn: string | null;
  endsOn: string | null;
  aiIncludeLimitedConsent: boolean;
  aiIncludeSensitiveSources: boolean;
  aiIncludeResearcherNotes: boolean;
  useProjectBrief: boolean;
}

export interface Participant {
  id: string;
  projectId: string;
  label: string;
  attributes: Record<string, string>;
  consentStatus: ConsentStatus;
  consentRecordedAt: string | null;
  consentNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantInput {
  label: string;
  attributes: Record<string, string>;
  consentStatus: ConsentStatus;
  consentNotes: string | null;
}

/** A source without its (possibly large) text, for lists. */
export interface ResearchSourceSummary {
  id: string;
  projectId: string;
  studyId: string;
  participantId: string | null;
  title: string;
  sourceType: SourceType;
  conductedAt: string | null;
  inputMethod: SourceInputMethod;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  isSensitive: boolean;
  status: SourceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchSource extends ResearchSourceSummary {
  contentText: string | null;
  storagePath: string | null;
  /** Why reading the text failed, in words a researcher can act on. */
  errorMessage: string | null;
  normalizedAt: string | null;
  /** What the researcher pasted or uploaded as notes; null when there are none. */
  notesText: string | null;
  /** Notes start with a time (12:40) that anchors them to the transcript. */
  notesHaveTimestamps: boolean;
}

export interface SourceMetadataInput {
  title: string;
  sourceType: SourceType;
  conductedAt: string | null;
  participantId: string | null;
  isSensitive: boolean;
}

export type CreateSourceInput = SourceMetadataInput & {
  projectId: string;
  studyId: string;
  createdBy: string;
} & (
    | { inputMethod: 'paste'; contentText: string }
    | { inputMethod: 'file'; file: File; contentText: string | null }
  );

export interface ProjectResearchCounts {
  studies: number;
  sources: number;
  participants: number;
}

export interface SearchResults {
  projects: { id: string; name: string; description: string | null }[];
  studies: { id: string; projectId: string; title: string; goal: string | null }[];
  sources: {
    id: string;
    projectId: string;
    studyId: string;
    title: string;
    sourceType: SourceType;
    /** A short piece of the source text around the match, when the match is in the text. */
    snippet: string | null;
  }[];
}

/** One line of a source's researcher notes. Never participant evidence. */
export interface SourceNote {
  id: string;
  sourceId: string;
  ordinal: number;
  content: string;
  /** Milliseconds into the interview, when the note has a time. */
  startMs: number | null;
  /** The transcript segment the note sits at, when it could be anchored. */
  anchorSegmentId: string | null;
  /** A short piece of the transcript at that moment, for display. */
  anchorSnippet: string | null;
}

export interface SourceNotesInput {
  /** The raw text, kept so it can be edited later. Empty clears the notes. */
  notesText: string;
  notesHaveTimestamps: boolean;
}

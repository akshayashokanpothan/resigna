/** Layer 2 of the Knowledge Model, Organize: evidence, observations, tags and source structure. */

export type SegmentKind = 'turn' | 'paragraph' | 'cue' | 'row' | 'page';

export interface SourceSegment {
  id: string;
  ordinal: number;
  kind: SegmentKind;
  /** Code point offsets into the source text, end exclusive. */
  startOffset: number;
  endOffset: number;
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  pageNumber: number | null;
  fields: Record<string, string> | null;
}

export interface SourceSpeaker {
  sourceId: string;
  speaker: string;
  participantId: string | null;
  isResearcher: boolean;
  /** A named teammate, when the speaker is a researcher on the team. */
  researcherUserId: string | null;
  /** A typed name, for a researcher who is not on the team. */
  researcherName: string | null;
  segmentCount: number;
}

export type EvidenceType = 'quote' | 'excerpt' | 'response' | 'data_point' | 'field_note';
export type Origin = 'human' | 'ai' | 'import';
export type ValidationStatus = 'draft' | 'suggested' | 'accepted' | 'rejected';

export type TagCategory =
  | 'theme'
  | 'pain_point'
  | 'need'
  | 'behaviour'
  | 'emotion'
  | 'persona_trait'
  | 'journey_stage'
  | 'custom';

export interface Tag {
  id: string;
  name: string;
  category: TagCategory;
  color: string | null;
}

export interface Evidence {
  id: string;
  projectId: string;
  sourceId: string;
  participantId: string | null;
  evidenceType: EvidenceType;
  content: string;
  startOffset: number | null;
  endOffset: number | null;
  startMs: number | null;
  speaker: string | null;
  origin: Origin;
  /** Who made it (for AI items, who ran the AI). Shown as the author chip. */
  createdBy?: string | null;
  validationStatus: ValidationStatus;
  /** Why the AI suggested it (AI evidence only). */
  aiRationale: string | null;
  createdAt: string;
  tags: Tag[];
  observationIds: string[];
}

/** Evidence with where it came from, for lists outside its source. */
export interface EvidenceWithSource extends Evidence {
  sourceTitle: string;
  studyId: string;
}

export type ObservationKind =
  'behaviour' | 'pain_point' | 'need' | 'goal' | 'motivation' | 'expectation' | 'other';

export interface ObservationEvidence {
  linkId: string;
  evidenceId: string;
  content: string;
  sourceId: string;
  sourceTitle: string;
  participantId: string | null;
  stance: 'supports' | 'contradicts' | 'context';
}

import type { BriefTag } from '@/modules/brief/domain/brief-context';

export interface Observation {
  id: string;
  projectId: string;
  studyId: string | null;
  kind: ObservationKind | null;
  content: string;
  origin: Origin;
  /** Who made it (for AI items, who ran the AI). Shown as the author chip. */
  createdBy?: string | null;
  validationStatus: ValidationStatus;
  aiRationale: string | null;
  /** How the AI related this to the project brief (only when the project had one). */
  briefTag?: BriefTag | null;
  createdAt: string;
  tags: Tag[];
  evidence: ObservationEvidence[];
}

export interface CreateEvidenceInput {
  projectId: string;
  sourceId: string;
  createdBy: string;
  content: string;
  startOffset: number;
  endOffset: number;
  startMs: number | null;
  speaker: string | null;
  participantId: string | null;
  evidenceType: EvidenceType;
}

export interface ObservationInput {
  kind: ObservationKind | null;
  content: string;
}

export interface EvidenceUsage {
  targetType: 'observation' | 'theme' | 'insight' | 'opportunity' | 'decision' | 'artifact_version';
  targetId: string;
  label: string;
  stance: string | null;
  via: 'direct' | 'observation' | 'citation';
}

// AI suggestions (Phase 4a) ----------------------------------------------------

export type PiiCategory =
  'name' | 'email' | 'phone' | 'address' | 'organisation' | 'id_number' | 'health' | 'other';

export interface PiiFlag {
  id: string;
  sourceId: string;
  category: PiiCategory;
  content: string;
  startOffset: number;
  endOffset: number;
  detector: 'pattern' | 'ai' | 'person';
  validationStatus: 'suggested' | 'accepted' | 'rejected';
  rationale: string | null;
}

export interface TagSuggestion {
  id: string;
  evidenceId: string;
  evidenceContent: string;
  tag: Tag;
  tagIsNew: boolean;
  rationale: string;
}

/** Everything AI suggested for one source that still waits for a person. */
export interface SourceSuggestions {
  evidence: Evidence[];
  observations: Observation[];
  tags: TagSuggestion[];
  personalData: PiiFlag[];
}

// Themes (Phase 4b) -------------------------------------------------------------

/** An observation's place in a theme. */
export interface ThemeMember {
  observationId: string;
  position: number;
  origin: Origin;
  /** 'suggested' while the theme (or the move) is an AI suggestion. */
  validationStatus: ValidationStatus;
  /** Why AI suggested this observation for the theme. */
  aiRationale: string | null;
}

/** A recurring pattern across observations: a column on the Themes board. */
/** A sticky someone added on a linked FigJam board, waiting for review (7c). */
export interface BoardSuggestion {
  observation: Observation;
  /** The themes (accepted or still suggested) whose section it was added in. */
  themeIds: string[];
}

export interface Theme {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  origin: Origin;
  /** Who made it (for AI items, who ran the AI). Shown as the author chip. */
  createdBy?: string | null;
  validationStatus: ValidationStatus;
  aiRationale: string | null;
  createdAt: string;
  members: ThemeMember[];
}

// Insights (Phase 4b) -----------------------------------------------------------

export type InsightConfidence = 'low' | 'medium' | 'high';

/** A quote an insight rests on, or one that pushes back on it. */
export interface InsightQuote {
  linkId: string;
  evidenceId: string;
  content: string;
  sourceId: string;
  sourceTitle: string;
  participantId: string | null;
  /** The study the source belongs to, for tracing a finding back (Phase 5c). */
  studyId?: string | null;
  studyTitle?: string | null;
}

/** An interpreted finding, drafted from a theme and tied to the quotes behind it. */
export interface Insight {
  id: string;
  projectId: string;
  statement: string;
  confidence: InsightConfidence | null;
  confidenceBasis: string | null;
  origin: Origin;
  /** Who made it (for AI items, who ran the AI). Shown as the author chip. */
  createdBy?: string | null;
  validationStatus: ValidationStatus;
  aiRationale: string | null;
  createdAt: string;
  themes: { id: string; name: string }[];
  supports: InsightQuote[];
  /** Quotes that push back on the finding (contradicting evidence). */
  contradicts: InsightQuote[];
}

export interface InsightInput {
  statement: string;
  confidence: InsightConfidence | null;
  confidenceBasis: string | null;
}

// Opportunities and decisions (Phase 6a) -----------------------------------------------

export const OPPORTUNITY_KINDS = [
  'how_might_we',
  'opportunity',
  'problem',
  'recommendation',
  'hypothesis',
] as const;
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number];
export type OpportunityPriority = 'now' | 'next' | 'later';

/** A design opportunity (HMW, problem, recommendation…) and the insights it comes from. */
export interface Opportunity {
  id: string;
  projectId: string;
  kind: OpportunityKind;
  title: string;
  description: string | null;
  priority: OpportunityPriority | null;
  origin: Origin;
  /** 'suggested' (AI, waiting for review) or 'accepted'. */
  validationStatus: ValidationStatus;
  aiRationale: string | null;
  createdAt: string;
  insightIds: string[];
  decisionIds: string[];
}

export interface OpportunityInput {
  kind: OpportunityKind;
  title: string;
  description: string | null;
  priority: OpportunityPriority | null;
  insightIds: string[];
}

export const DECISION_STATUSES = ['proposed', 'accepted', 'rejected', 'superseded'] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

/** A product or design decision and what it rests on. Made by people only. */
export interface Decision {
  id: string;
  projectId: string;
  title: string;
  rationale: string | null;
  status: DecisionStatus;
  decidedAt: string | null;
  supersededBy: string | null;
  createdAt: string;
  insightIds: string[];
  opportunityIds: string[];
}

export interface DecisionInput {
  title: string;
  rationale: string | null;
  status: Exclude<DecisionStatus, 'superseded'>;
  insightIds: string[];
  opportunityIds: string[];
}

/** Why an insight that something rests on no longer stands on evidence. */
export type InsightRisk = 'rejected' | 'no_evidence';

// Pattern cards (Phase 4) ---------------------------------------------------------

/** A quote a pattern card rests on, or one that pushes back. */
export interface PatternQuote {
  evidenceId: string;
  content: string;
  sourceId: string;
  sourceTitle: string;
  participantId: string | null;
}

/**
 * "Potential pattern detected": a topic that comes up across several sources.
 * The counts were worked out from its quotes on the server, not by a model.
 */
export interface ResearchSignal {
  id: string;
  projectId: string;
  /** pattern: comes up across sources. gap: little evidence yet. contradiction: quotes disagree. */
  kind: 'pattern' | 'gap' | 'contradiction';
  topic: string;
  rationale: string;
  status: 'open' | 'dismissed' | 'themed';
  sourceCount: number;
  totalSources: number;
  participantCount: number;
  totalParticipants: number;
  themeId: string | null;
  createdAt: string;
  supports: PatternQuote[];
  contradicts: PatternQuote[];
}

/**
 * A theme or insight elsewhere in the workspace that talks about the same
 * things (Phase 5a). Found by shared words for now; embeddings can replace
 * the matching later without changing this shape.
 */
export interface RelatedItem {
  kind: 'theme' | 'insight';
  id: string;
  projectId: string;
  projectName: string;
  studyId: string | null;
  studyTitle: string | null;
  label: string;
  /** The words both share, as written in this item. */
  sharedWords: string[];
  score: number;
}

/**
 * One knowledge search hit on the Research page (Phase 5d): an accepted theme,
 * an accepted or draft insight, or an accepted quote (never from a participant
 * who withdrew consent).
 */
export type KnowledgeSearchHit =
  | {
      kind: 'theme';
      id: string;
      projectId: string;
      name: string;
      description: string | null;
      observationCount: number;
    }
  | {
      kind: 'insight';
      id: string;
      projectId: string;
      statement: string;
      description: string | null;
      confidence: 'low' | 'medium' | 'high' | null;
      status: 'accepted' | 'draft';
    }
  | {
      kind: 'quote';
      id: string;
      projectId: string;
      sourceId: string;
      /** The quote, cut to the part around the match when it is long. */
      text: string;
      sourceTitle: string;
      /** Participant label, else the speaker name, if known. */
      speaker: string | null;
    };

export interface KnowledgeSearchResults {
  themes: Extract<KnowledgeSearchHit, { kind: 'theme' }>[];
  insights: Extract<KnowledgeSearchHit, { kind: 'insight' }>[];
  quotes: Extract<KnowledgeSearchHit, { kind: 'quote' }>[];
}

/** One active project on the Overview page: what's there and what's waiting (Phase 5c). */
export interface ProjectOverview {
  projectId: string;
  projectName: string;
  updatedAt: string;
  studies: number;
  sources: number;
  sourcesWithoutQuotes: number;
  quotes: number;
  participants: number;
  observations: number;
  unsortedObservations: number;
  themes: number;
  themesWithoutInsights: number;
  insights: number;
  draftInsights: number;
  openPatterns: number;
  openGaps: number;
  openContradictions: number;
}

/** An open card anywhere in the workspace, for the Overview page. */
export interface WorkspaceSignal {
  id: string;
  projectId: string;
  projectName: string;
  kind: ResearchSignal['kind'];
  topic: string;
  rationale: string;
  createdAt: string;
}

// Research library (Research page start screen and "See all" lists, 2 Dec 2026) ---------

export type LibraryKind = 'insight' | 'theme' | 'quote' | 'source';

export interface LibraryInsight {
  id: string;
  projectId: string;
  statement: string;
  description: string | null;
  status: 'accepted' | 'draft';
  confidence: 'low' | 'medium' | 'high' | null;
  /** Quotes linked as support (not rejected). */
  quoteCount: number;
  createdAt: string;
}

export interface LibraryTheme {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  /** Accepted observations sorted into the theme. */
  observationCount: number;
  createdAt: string;
}

export interface LibrarySource {
  id: string;
  projectId: string;
  title: string;
  sourceType: string;
  participantLabel: string | null;
  createdAt: string;
}

export interface LibraryQuote {
  id: string;
  projectId: string;
  sourceId: string;
  text: string;
  sourceTitle: string;
  /** Participant label, else the speaker name, if known. */
  speaker: string | null;
  createdAt: string;
}

/** What the Research page shows before anything is typed. */
export interface LibraryOverview {
  insights: LibraryInsight[];
  insightCount: number;
  /** Most-used themes first. */
  themes: LibraryTheme[];
  themeCount: number;
  sources: LibrarySource[];
  sourceCount: number;
  quotes: LibraryQuote[];
  /** Short search ideas from the most-used tags (else theme names). */
  suggestions: string[];
}

/** Every item of one kind, newest first (most-used first for themes), for "See all". */
export type LibraryBrowse =
  | { kind: 'insight'; items: LibraryInsight[] }
  | { kind: 'theme'; items: LibraryTheme[] }
  | { kind: 'quote'; items: LibraryQuote[] }
  | { kind: 'source'; items: LibrarySource[] };

/** Created dates of search results, by id, for the Date filter. */
export type CreatedDates = Record<string, string>;

/**
 * Artifacts (roadmap Phase 6b): design outputs built on the Knowledge Model.
 * Personas come first; journey maps, reports and the rest reuse the same
 * engine (6c). Each save is a new version; every claim cites what it rests on.
 */

export const ARTIFACT_TYPES = [
  'persona',
  'journey_map',
  'report',
  'summary',
  'opportunity_map',
  'affinity_map',
  'presentation',
] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export type ArtifactStatus =
  'draft' | 'generating' | 'in_review' | 'published' | 'failed' | 'archived';
export type VersionOrigin = 'human' | 'ai' | 'import';

export interface Artifact {
  id: string;
  projectId: string;
  projectName: string | null;
  type: ArtifactType;
  title: string;
  status: ArtifactStatus;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArtifactVersionSummary {
  id: string;
  version: number;
  origin: VersionOrigin;
  createdAt: string;
  createdBy: string | null;
  /** The version this one restored, when it is a restore. */
  restoredFrom: number | null;
}

export interface ArtifactDetail extends Artifact {
  versions: ArtifactVersionSummary[];
}

// Citations ------------------------------------------------------------------------------

export type CiteKind = 'insight' | 'theme' | 'observation' | 'evidence' | 'opportunity';

/** Why a citation no longer holds (artifact_claim_risks, migration 0021). */
export type CiteRisk = 'deleted' | 'rejected' | 'consent_withdrawn' | 'no_evidence';

/** What a line rests on, with what the page needs to show and open it. */
export interface Cite {
  kind: CiteKind;
  /** Null when the cited item was deleted. */
  id: string | null;
  label: string;
  /** For a quote: its source, to open it there. */
  sourceId?: string | null;
  /** For a quote: who said it (participant code). */
  participant?: string | null;
  risk?: CiteRisk;
}

// Documents ------------------------------------------------------------------------------

/** The templates the app can build (6b persona, 6c the rest). */
export const TEMPLATE_TYPES = [
  'persona',
  'journey_map',
  'report',
  'summary',
  'opportunity_map',
] as const;
export type TemplateType = (typeof TEMPLATE_TYPES)[number];

/**
 * One line of an artifact. In a quotes section the quote is the cited
 * evidence (read live, never copied) and `text` is an optional note. In a
 * journey map, `stage` places the line in a stage (column).
 */
export interface ArtifactLine {
  id: string;
  text: string;
  cites: Cite[];
  stage?: string;
}

/** A stage of a journey map (a column). */
export interface Stage {
  id: string;
  name: string;
}

/** An artifact as the page edits and shows it. Sections are the template's. */
export interface ArtifactDoc {
  type: TemplateType;
  name: string;
  summary: string;
  basedOn: string;
  stages: Stage[];
  sections: Record<string, ArtifactLine[]>;
}

/**
 * An artifact as a version stores it (content_schema 1): words only, no
 * citations and no quote text. Personas saved in 6b have the same shape.
 */
export interface ArtifactContent {
  kind: TemplateType;
  name: string;
  summary: string;
  basedOn: string;
  stages?: Stage[];
  sections: Record<string, { id: string; text: string; stage?: string }[]>;
  restoredFrom?: number;
}

/** A citation row as save_artifact_version takes it. */
export interface CitationInput {
  claim_path: string;
  insight_id?: string;
  theme_id?: string;
  observation_id?: string;
  evidence_id?: string;
  opportunity_id?: string;
}

/** One saved version, ready to show. */
export interface ArtifactVersion {
  id: string;
  artifactId: string;
  version: number;
  origin: VersionOrigin;
  createdAt: string;
  doc: ArtifactDoc;
}

/** A persona draft as the AI route returns it (modules/ai/server/persona.server.ts). */
export interface PersonaDraftLine {
  text: string;
  insightIds: string[];
  evidenceIds: string[];
}

export interface PersonaDraft {
  name: string;
  summary: string;
  basedOn: string;
  goals: PersonaDraftLine[];
  needs: PersonaDraftLine[];
  painPoints: PersonaDraftLine[];
  behaviours: PersonaDraftLine[];
  quotes: string[];
}

export interface PersonaDraftResult {
  runId: string;
  costUsd: number;
  dropped: number;
  draft: PersonaDraft;
}

/** A journey map, report, summary or opportunity map draft (modules/ai/server/artifact-draft.server.ts). */
export interface ArtifactDraftLine {
  section: string;
  text: string;
  insightIds: string[];
  opportunityIds: string[];
  evidenceIds: string[];
  stage?: string;
}

export interface ArtifactDraft {
  type: Exclude<TemplateType, 'persona'>;
  name: string;
  summary: string;
  basedOn: string;
  stages: Stage[];
  lines: ArtifactDraftLine[];
}

export interface ArtifactDraftResult {
  runId: string;
  costUsd: number;
  dropped: number;
  draft: ArtifactDraft;
}

// Sharing (6d) ----------------------------------------------------------------------------

/** A read-only link to an artifact, for people without an account. */
export interface ArtifactShare {
  id: string;
  token: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/** What a share link shows (shared_artifact): ids, sources and people left out. */
export interface SharedArtifact {
  type: string;
  title: string;
  version: number;
  updatedAt: string;
  doc: ArtifactDoc;
}

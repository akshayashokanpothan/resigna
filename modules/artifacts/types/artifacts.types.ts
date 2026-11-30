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

// Personas -------------------------------------------------------------------------------

export const PERSONA_SECTIONS = ['goals', 'needs', 'painPoints', 'behaviours', 'quotes'] as const;
export type PersonaSectionId = (typeof PERSONA_SECTIONS)[number];

/**
 * One line of a persona. In the quotes section the quote is the cited
 * evidence (read live, never copied) and `text` is an optional note.
 */
export interface PersonaLine {
  id: string;
  text: string;
  cites: Cite[];
}

/** A persona as the page edits and shows it. */
export interface PersonaDoc {
  name: string;
  summary: string;
  basedOn: string;
  sections: Record<PersonaSectionId, PersonaLine[]>;
}

/** A persona as a version stores it (content_schema 1): no citations, no quote text. */
export interface PersonaContent {
  kind: 'persona';
  name: string;
  summary: string;
  basedOn: string;
  sections: Record<PersonaSectionId, { id: string; text: string }[]>;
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
  doc: PersonaDoc;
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

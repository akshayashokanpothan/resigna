import type { SharedPayload } from '@/modules/artifacts/shared';

export type BlockKind = 'heading' | 'text' | 'insight' | 'opportunity' | 'decision' | 'artifact';

/** One block of a page as the author saved it: ids only, the words are read live. */
export interface FindingsBlock {
  id: string;
  kind: BlockKind;
  /** heading and text blocks */
  text?: string;
  /** insight, opportunity, decision and artifact blocks */
  ref?: string;
}

export type FindingsStatus = 'draft' | 'published';

/** An introduction an engine wrote, next to the plain one it stands in for. */
export interface IntroAi {
  by: string;
  text: string;
  plain: string;
}

export interface FindingsPage {
  id: string;
  projectId: string;
  title: string;
  intro: string | null;
  introAi: IntroAi | null;
  status: FindingsStatus;
  blocks: FindingsBlock[];
  publishedAt: string | null;
  updatedAt: string;
  /** Published, and the draft differs from what is live. */
  hasUnpublishedChanges: boolean;
}

export interface FindingsQuote {
  text: string;
  participant: string | null;
  source: string;
  date: string | null;
}

export interface FindingsSupport {
  quotes: number;
  sources: number;
  totalSources: number;
  contradicting: number;
  items: FindingsQuote[];
}

interface RenderedBase {
  id: string;
  /** When the item behind the block last changed. */
  updatedAt?: string | null;
}

export type RenderedBlock =
  | (RenderedBase & { kind: 'heading' | 'text'; text: string })
  | (RenderedBase & {
      kind: 'insight';
      statement: string;
      description: string | null;
      confidence: 'low' | 'medium' | 'high' | null;
      support: FindingsSupport;
    })
  | (RenderedBase & {
      kind: 'opportunity';
      title: string;
      description: string | null;
      opportunityKind: string;
      priority: 'now' | 'next' | 'later' | null;
    })
  | (RenderedBase & {
      kind: 'decision';
      title: string;
      rationale: string | null;
      decidedAt: string | null;
    })
  | (RenderedBase & { kind: 'artifact'; artifact: SharedPayload });

/** A page as a reader sees it (sanitized by the database). */
export interface RenderedPage {
  title: string;
  intro: string | null;
  workspace: string | null;
  publishedAt: string | null;
  showFooter: boolean;
  blocks: RenderedBlock[];
}

export type PublicResult =
  | { status: 'ok'; page: RenderedPage }
  | { status: 'passcode_required' | 'wrong_passcode' | 'locked' };

export interface FindingsShare {
  id: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  hasPasscode: boolean;
}

export interface FindingsStats {
  views: number;
  uniques: number;
  expands: number;
  /** Last 14 days, oldest first. */
  days: { day: string; views: number; uniques: number }[];
  expandsByBlock: Record<string, number>;
}

export type ReactionKind = 'helpful' | 'question';
export interface FindingsReactions {
  /** block id → counts */
  counts: Record<string, { helpful: number; question: number }>;
  /** the signed-in person's own marks */
  mine: Record<string, ReactionKind>;
}

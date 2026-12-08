'use client';

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import {
  knowledgeService,
  nextSteps,
  type NextStep,
  type ProjectOverview,
  type WorkspaceSignal,
} from '@/modules/knowledge';
import type { AskResult } from '@/modules/ai/ask/ask.types';
import { queryKeys } from '@/shared/constants/query-keys';
import {
  intentOf,
  mergeResults,
  projectNamed,
  projectSummary,
  searchLead,
  searchWords,
  wordsAsWritten,
  type AgentIntent,
  type RankedResults,
} from '../domain/agent.domain';

export interface AgentAnswer {
  intent: AgentIntent;
  lead: string;
  words: string[];
  found: RankedResults;
  /** How many of each kind matched in all, before the answer was cut to the best few. */
  totals: { insights: number; themes: number; quotes: number };
  steps: NextStep[];
  /** Project names by id, to label where each hit comes from. */
  projectNames: Record<string, string>;
}

export interface AgentTurn {
  id: string;
  question: string;
  /** The project the question was limited to, if any. */
  scopeId: string | null;
  status: 'thinking' | 'done' | 'error';
  answer?: AgentAnswer;
  /** Set when Ask your research answered (cited answer, cited results, or not enough evidence). */
  ask?: AskResult;
}

interface AgentState {
  turns: AgentTurn[];
  add: (turn: AgentTurn) => void;
  update: (id: string, patch: Partial<AgentTurn>) => void;
  clear: () => void;
}

/** The R-Agent conversation. Kept while you move around the app; a reload or New chat clears it. */
export const useAgentStore = create<AgentState>()((set) => ({
  turns: [],
  add: (turn) => set((s) => ({ turns: [...s.turns, turn] })),
  update: (id, patch) =>
    set((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
  clear: () => set({ turns: [] }),
}));

const LIMITS = { insights: 3, themes: 4, quotes: 6 } as const;

/**
 * Ask R-Agent a question. On Resigna Basic there is no AI model: the question
 * is split into search words, each is searched in the workspace's knowledge,
 * and the answer lists what matched with every quote cited and linked.
 */
export function useAskAgent(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  const { add, update } = useAgentStore();

  return useCallback(
    async (question: string, scopeId: string | null = null) => {
      const text = question.trim();
      if (!workspaceId || !text) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      add({ id, question: text, scopeId, status: 'thinking' });
      try {
        const overview = await queryClient.fetchQuery({
          queryKey: queryKeys.research.overview(workspaceId),
          queryFn: async () => {
            const [projects, signals] = await Promise.all([
              knowledgeService().workspaceOverview(workspaceId),
              knowledgeService().listWorkspaceSignals(workspaceId),
            ]);
            return { projects, signals } as {
              projects: ProjectOverview[];
              signals: WorkspaceSignal[];
            };
          },
          staleTime: 30_000,
        });
        const projects = overview.projects;
        const projectNames = Object.fromEntries(projects.map((p) => [p.projectId, p.projectName]));
        const named = scopeId ? null : projectNamed(text, projects);
        const project = scopeId ? (projects.find((p) => p.projectId === scopeId) ?? null) : named;
        const intent = intentOf(text, !!project);
        const none: RankedResults = { insights: [], themes: [], quotes: [] };
        const zero = { insights: 0, themes: 0, quotes: 0 };

        if (intent === 'next') {
          const steps = nextSteps(project ? [project] : projects, 8);
          update(id, {
            status: 'done',
            answer: {
              intent,
              lead: steps.length
                ? `${steps.length === 1 ? 'One thing is' : `${steps.length} things are`} waiting${project ? ` in ${project.projectName}` : ''}. Start at the top.`
                : 'Nothing is waiting. Add another interview when you have one.',
              words: [],
              found: none,
              totals: zero,
              steps,
              projectNames,
            },
          });
          return;
        }

        if (intent === 'summary' && project) {
          update(id, {
            status: 'done',
            answer: {
              intent,
              lead: projectSummary(project),
              words: [],
              found: none,
              totals: zero,
              steps: nextSteps([project], 4),
              projectNames,
            },
          });
          return;
        }

        // Words from the project's name only pick the project, so leave them out of the search.
        const rest = named ? text.replace(new RegExp(escape(named.projectName), 'ig'), ' ') : text;

        // Ask your research: a project (chosen or named) is answered on the server through the
        // consent filter, with a "not enough evidence" check. Without a project the whole
        // workspace is asked, which is an Atlas feature; on other plans the keyword search below runs.
        const asked = await askServer({
          workspaceId,
          question: rest.trim().length >= 3 ? rest.trim() : text,
          scope: project ? 'project' : 'workspace',
          projectId: project?.projectId ?? null,
        });
        if (asked.ok) {
          update(id, { status: 'done', ask: asked.result });
          return;
        }
        if (asked.code !== 'plan_required') {
          update(id, { status: 'error' });
          return;
        }
        const words = searchWords(rest);
        const perWord = await Promise.all(
          words.map(async (word) => ({
            word,
            results: await queryClient.fetchQuery({
              queryKey: queryKeys.research.knowledgeSearch(workspaceId, word),
              queryFn: () => knowledgeService().search(workspaceId, word),
              staleTime: 30_000,
            }),
          })),
        );
        const merged = mergeResults(perWord, project?.projectId);
        const found: RankedResults = {
          insights: merged.insights.slice(0, LIMITS.insights),
          themes: merged.themes.slice(0, LIMITS.themes),
          quotes: merged.quotes.slice(0, LIMITS.quotes),
        };
        const projectsHit = new Set(
          [...merged.insights, ...merged.themes, ...merged.quotes].map((h) => h.projectId),
        ).size;
        update(id, {
          status: 'done',
          answer: {
            intent: 'search',
            lead: searchLead(
              wordsAsWritten(rest, words),
              merged,
              project?.projectName ?? null,
              projectsHit,
            ),
            words,
            found,
            totals: {
              insights: merged.insights.length,
              themes: merged.themes.length,
              quotes: merged.quotes.length,
            },
            steps: [],
            projectNames,
          },
        });
      } catch {
        update(id, { status: 'error' });
      }
    },
    [workspaceId, queryClient, add, update],
  );
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type AskReply = { ok: true; result: AskResult } | { ok: false; code: string | null };

async function askServer(body: {
  workspaceId: string;
  question: string;
  scope: 'project' | 'workspace';
  projectId: string | null;
}): Promise<AskReply> {
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as (AskResult & { code?: string }) | null;
    if (res.ok && json) return { ok: true, result: json };
    return { ok: false, code: json?.code ?? null };
  } catch {
    return { ok: false, code: null };
  }
}

/** Thumbs up or down on an answer; wrongCitation flags a quote that doesn't support its sentence. */
export async function sendAskFeedback(
  messageId: string,
  feedback: 'up' | 'down' | null,
  wrongCitation = false,
): Promise<boolean> {
  try {
    const res = await fetch(`/api/ask/${messageId}/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ feedback, wrongCitation }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

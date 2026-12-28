'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SquarePen } from '@/shared/icons';
import { useFirstWorkspace, useWorkspaceAccess } from '@/modules/workspace';
import { useWorkspaceOverview } from '@/modules/knowledge';
import { IconButton } from '@/shared/components/IconButton';
import { LogoSymbol } from '@/shared/components/Logo';
import { ROUTES } from '@/shared/constants/routes';
import { useAgentStore, useAskAgent } from '../hooks/use-agent';
import { useAgentRuns } from '../hooks/use-runs';
import { AgentAnswer } from './AgentAnswer';
import { AskBox } from './AskBox';
import { RunRow } from './runs/RunRow';
import { RunStarter } from './runs/RunStarter';
import { examplesFor } from './examples';

/**
 * R-Agent (Linear-style agent page): ask about your research in plain words.
 * Empty, it is a centred ask box with examples; once asked, a conversation
 * with the ask box at the bottom. `?q=` asks straight away (from ⌘K or a link).
 */
export function AgentPage() {
  const { workspace } = useFirstWorkspace();
  const overview = useWorkspaceOverview(workspace?.id);
  const projects = overview.data?.projects ?? [];
  const { canEdit } = useWorkspaceAccess();
  const runs = useAgentRuns(workspace?.id).data ?? [];
  const ask = useAskAgent(workspace?.id);
  const { turns, clear } = useAgentStore();
  const [draft, setDraft] = useState('');
  const params = useSearchParams();
  const router = useRouter();
  const asked = useRef<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = params.get('q');
    if (!q) {
      asked.current = null;
      return;
    }
    if (!workspace?.id || asked.current === q) return;
    asked.current = q;
    void ask(q);
    router.replace(ROUTES.agent());
  }, [params, workspace?.id, ask, router]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [turns]);

  const busy = turns.some((t) => t.status === 'thinking');
  const examples = examplesFor(projects, overview.data?.signals ?? []);

  if (!turns.length)
    return (
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 pt-[10vh] pb-10">
        <div className="flex w-full max-w-[720px] flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <LogoSymbol size={36} title="" />
            <h2 className="type-heading-md text-fg">Ask R-Agent</h2>
            <p className="max-w-md text-sm text-fg-secondary">
              Answers come from your own research: insights, themes and quotes, each linked to where
              it was said.
            </p>
          </div>
          <AskBox
            projects={projects}
            onAsk={(q, scope) => void ask(q, scope)}
            autoFocus
            value={draft}
            onValueChange={setDraft}
          />
          <ul aria-label="Examples" className="grid w-full gap-2 sm:grid-cols-2">
            {examples.map((e) => (
              <li key={e.text}>
                <button
                  type="button"
                  onClick={() => void ask(e.text)}
                  className="flex w-full flex-col items-start gap-0.5 rounded-card border border-border px-3.5 py-3 text-left transition-colors hover:bg-layer-hover focus-ring"
                >
                  <span className="text-[13px] text-fg">{e.text}</span>
                  <span className="text-xs text-fg-secondary">{e.hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-fg-secondary">
            Resigna Basic answers with keyword search, no AI model. Open it anywhere with ⌘J.
          </p>
          {canEdit && projects.length > 0 && (
            <section aria-label="Goals" className="w-full">
              <h2 className="mb-2 text-xs font-medium text-fg-secondary">Or give it a goal</h2>
              <RunStarter projects={projects} />
            </section>
          )}
          {runs.length > 0 && (
            <section aria-label="Runs" className="w-full">
              <h2 className="mb-2 text-xs font-medium text-fg-secondary">Runs</h2>
              <ul
                role="list"
                className="divide-y divide-border overflow-hidden rounded-card border border-border"
              >
                {runs.slice(0, 8).map((r) => (
                  <RunRow key={r.id} run={r} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8 py-6">
          <div className="flex justify-end">
            <IconButton icon={SquarePen} label="New chat" onClick={clear} size="sm" />
          </div>
          {turns.map((t) => (
            <AgentAnswer key={t.id} turn={t} onRetry={() => void ask(t.question, t.scopeId)} />
          ))}
          <div ref={end} />
        </div>
      </div>
      <div className="shrink-0 px-4 pb-4">
        <div className="mx-auto w-full max-w-[720px]">
          <AskBox
            projects={projects}
            onAsk={(q, scope) => void ask(q, scope)}
            size="md"
            autoFocus
            busy={busy}
            placeholder="Ask a follow-up…"
            value={draft}
            onValueChange={setDraft}
          />
        </div>
      </div>
    </div>
  );
}

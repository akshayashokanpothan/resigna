import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { matchesOffLimits, offLimitsPatterns } from '@/modules/brief/domain/brief-context';
import { getAIProvider } from '../providers';
import { loadAISettings, loadBriefForAi, loadOffLimits } from '../repositories/ai.repository';
import { checkClaimsV1, type CheckClaimsInput } from '../tasks/check-claims.v1';
import { resolveRef } from '../tasks/refs';
import {
  writeFindingsIntroV1,
  type WriteFindingsIntroInput,
} from '../tasks/write-findings-intro.v1';
import { runAITask } from './run-task.server';

interface Where {
  projectId: string;
  workspaceId: string;
  userId: string;
}

/**
 * An introduction for a findings page, from accepted insights. Null on Resigna Basic, or when
 * every insight touches an off-limits topic: the plain introduction stands.
 */
export async function runFindingsIntro(
  supabase: SupabaseClient,
  args: Where & {
    study: string;
    studyId: string;
    insights: WriteFindingsIntroInput['insights'];
  },
): Promise<{ intro: string; engine: string } | null> {
  const [settings, offLimits, brief] = await Promise.all([
    loadAISettings(supabase, args.workspaceId),
    loadOffLimits(supabase, args.projectId),
    loadBriefForAi(supabase, args.projectId, args.studyId),
  ]);
  const provider = getAIProvider(settings);
  const patterns = offLimitsPatterns(offLimits);
  const insights = args.insights.filter((i) => !matchesOffLimits(i.statement, patterns));
  if (provider.free || insights.length === 0) return null;
  const { output } = await runAITask(supabase, {
    projectId: args.projectId,
    userId: args.userId,
    task: writeFindingsIntroV1,
    input: { study: args.study, goal: brief?.decision ?? brief?.goal ?? null, insights },
    provider,
  });
  return { intro: output.intro.trim(), engine: provider.name };
}

export interface Overclaim {
  id: string;
  why: string;
  suggestion: string;
}

/** Findings that say more than their quotes. Callers check hasChorus() first. */
export async function runClaimCheck(
  supabase: SupabaseClient,
  args: Where & { input: CheckClaimsInput },
): Promise<Overclaim[]> {
  const settings = await loadAISettings(supabase, args.workspaceId);
  const { output } = await runAITask(supabase, {
    projectId: args.projectId,
    userId: args.userId,
    task: checkClaimsV1,
    input: args.input,
    provider: getAIProvider(settings),
  });
  const seen = new Set<string>();
  return output.overclaims.flatMap((o) => {
    const id = resolveRef('F', args.input.findings, o.finding);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, why: o.why.trim(), suggestion: o.suggestion.trim() }];
  });
}

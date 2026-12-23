import { expect, type Page } from '@playwright/test';
import { adminClient } from './users';

export interface SeedInterview {
  person: string;
  consent?: 'granted' | 'limited' | 'pending' | 'withdrawn';
  text: string;
}

export interface SeededStudy {
  projectId: string;
  studyId: string;
  /** Participant ids by label. */
  people: Record<string, string>;
}

/** Puts a study with read interviews in the signed-in user's workspace, without clicking it in. */
export async function seedStudy(
  page: Page,
  email: string,
  input: { project: string; study: string; interviews: SeedInterview[] },
): Promise<SeededStudy> {
  const admin = adminClient();
  const one = async (q: PromiseLike<{ data: unknown; error: unknown }>) => {
    const { data, error } = await q;
    if (error || !data) throw error ?? new Error('Nothing came back');
    return data as { id: string };
  };
  const users = await admin.auth.admin.listUsers({ perPage: 1000 });
  const userId = users.data.users.find((u) => u.email === email)!.id;
  const { id: workspaceId } = await one(
    admin.from('workspaces').select('id').eq('owner_id', userId).single(),
  );
  const { id: projectId } = await one(
    admin
      .from('projects')
      .insert({ workspace_id: workspaceId, name: input.project, created_by: userId })
      .select('id')
      .single(),
  );
  const { id: studyId } = await one(
    admin
      .from('studies')
      .insert({ project_id: projectId, title: input.study, created_by: userId })
      .select('id')
      .single(),
  );
  const people: Record<string, string> = {};
  for (const [i, interview] of input.interviews.entries()) {
    const consent = interview.consent ?? 'granted';
    const { id: participantId } = await one(
      admin
        .from('participants')
        .insert({
          project_id: projectId,
          label: interview.person,
          consent_status: consent,
          consent_recorded_at: consent === 'pending' ? null : new Date().toISOString(),
          created_by: userId,
        })
        .select('id')
        .single(),
    );
    people[interview.person] = participantId;
    const { id: sourceId } = await one(
      admin
        .from('research_sources')
        .insert({
          project_id: projectId,
          study_id: studyId,
          participant_id: participantId,
          title: `Interview ${i + 1}`,
          source_type: 'interview_transcript',
          input_method: 'paste',
          content_text: interview.text,
          created_by: userId,
        })
        .select('id')
        .single(),
    );
    const read = await page.request.post(`/api/research/sources/${sourceId}/extract`);
    expect(read.ok(), await read.text()).toBe(true);
  }
  return { projectId, studyId, people };
}

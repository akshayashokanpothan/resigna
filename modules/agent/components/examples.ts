import type { ProjectOverview, WorkspaceSignal } from '@/modules/knowledge';

const short = (s: string, max = 40) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Questions R-Agent can answer on Resigna Basic, from the workspace's own projects and signals. */
export function examplesFor(projects: ProjectOverview[], signals: WorkspaceSignal[]) {
  const out: { text: string; hint: string }[] = [
    { text: 'What should I work on next?', hint: 'Next steps across your projects' },
  ];
  if (projects[0])
    out.push({ text: `Summarise ${projects[0].projectName}`, hint: 'Where a project stands' });
  const topic = signals[0]?.topic;
  out.push({
    text: `What do people say about ${topic ? short(topic.toLowerCase()) : 'onboarding'}?`,
    hint: 'Insights, themes and quotes, with sources',
  });
  if (projects[1])
    out.push({ text: `Summarise ${projects[1].projectName}`, hint: 'Where a project stands' });
  else out.push({ text: 'Which quotes mention pricing?', hint: 'Evidence from your interviews' });
  return out.slice(0, 4);
}

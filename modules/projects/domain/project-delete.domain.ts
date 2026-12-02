/**
 * Deleting a project (migration 0028). The person types "Delete <Project Name>".
 * Spaces around the phrase are ignored and "delete" can be any case; the name must
 * match exactly. The database applies the same rule in project_delete_phrase_matches.
 */
export function projectDeletePhrase(projectName: string): string {
  return `Delete ${projectName.trim()}`;
}

export function deletePhraseMatches(typed: string, projectName: string): boolean {
  const value = typed.trim();
  const name = projectName.trim();
  if (!name || value.slice(0, 6).toLowerCase() !== 'delete') return false;
  if (!/^\s$/.test(value.charAt(6))) return false;
  return value.slice(7).trimStart() === name;
}

/** What deleting a project removes, from project_delete_summary. */
export interface ProjectDeleteSummary {
  canDelete: boolean;
  isArchived: boolean;
  trashDays: number;
  studies: number;
  sources: number;
  files: number;
  participants: number;
  quotes: number;
  observations: number;
  themes: number;
  insights: number;
  opportunities: number;
  artifacts: number;
}

const SUMMARY_LABELS: [keyof ProjectDeleteSummary, string, string][] = [
  ['studies', 'study', 'studies'],
  ['sources', 'source', 'sources'],
  ['files', 'uploaded file', 'uploaded files'],
  ['participants', 'participant', 'participants'],
  ['quotes', 'quote', 'quotes'],
  ['observations', 'observation', 'observations'],
  ['themes', 'theme', 'themes'],
  ['insights', 'insight', 'insights'],
  ['opportunities', 'opportunity', 'opportunities'],
  ['artifacts', 'design output', 'design outputs'],
];

/** "3 studies", "1 source"… for every kind the project has; empty kinds are left out. */
export function summaryLines(summary: ProjectDeleteSummary): string[] {
  return SUMMARY_LABELS.flatMap(([key, one, many]) => {
    const n = summary[key] as number;
    return n > 0 ? [`${n.toLocaleString('en')} ${n === 1 ? one : many}`] : [];
  });
}

/** Whole days left before a project in the trash is removed for good (never below 0). */
export function daysUntilPurge(purgeAfter: string, now: Date = new Date()): number {
  const ms = new Date(purgeAfter).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

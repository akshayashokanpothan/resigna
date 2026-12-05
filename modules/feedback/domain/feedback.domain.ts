export const ISSUE_CATEGORIES = [
  'bug',
  'looks_wrong',
  'ai_suggestions',
  'slow_or_stuck',
  'data_or_sign_in',
  'idea',
  'other',
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<IssueCategory, string> = {
  bug: 'Bug',
  looks_wrong: 'Looks wrong',
  ai_suggestions: 'AI suggestions',
  slow_or_stuck: 'Slow or stuck',
  data_or_sign_in: 'Data or sign-in',
  idea: 'Idea',
  other: 'Other',
};

export const ISSUE_PRIORITIES = ['low', 'medium', 'high', 'blocking'] as const;
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const PRIORITY_LABELS: Record<IssuePriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  blocking: 'Blocks my work',
};

export type IssueStatus = 'new' | 'seen' | 'in_progress' | 'fixed' | 'closed';

export const STATUS_LABELS: Record<IssueStatus, string> = {
  new: 'New',
  seen: 'Seen',
  in_progress: 'In progress',
  fixed: 'Fixed',
  closed: 'Closed',
};

export const MAX_SCREENSHOTS = 3;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
export const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export const TITLE_MIN = 3;
export const TITLE_MAX = 140;
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 4000;

/** "RSG-0042": the reference a person quotes when they write to us. */
export function formatIssueRef(refNumber: number): string {
  return `RSG-${String(refNumber).padStart(4, '0')}`;
}

/**
 * Adds new images to the ones already chosen: only images up to 5 MB, at most 3 in all.
 * `notice` says what was left out, or is null when everything fit.
 */
export function addScreenshots(
  current: File[],
  incoming: File[],
): { files: File[]; notice: string | null } {
  const files = [...current];
  let notice: string | null = null;
  for (const file of incoming) {
    if (!SCREENSHOT_TYPES.includes(file.type)) {
      notice = `${file.name || 'That file'} is not a PNG, JPG, WebP or GIF image.`;
    } else if (file.size > MAX_SCREENSHOT_BYTES) {
      notice = `${file.name || 'That image'} is over 5 MB.`;
    } else if (files.length >= MAX_SCREENSHOTS) {
      notice = `You can add up to ${MAX_SCREENSHOTS} screenshots.`;
    } else {
      files.push(file);
    }
  }
  return { files, notice };
}

/** A file name that is safe in a storage path. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(-80) || 'screenshot.png';
}

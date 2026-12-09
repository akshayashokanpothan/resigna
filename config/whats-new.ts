/**
 * Release notes shown in the sidebar's "What's new" card and its dialog, newest first.
 * Add an entry when a release reaches GA; the card comes back for everyone who dismissed
 * an older one.
 */
export interface ReleaseNote {
  /** Stable id; dismissing the card remembers the newest id seen. */
  id: string;
  /** ISO date the release reached GA. */
  date: string;
  title: string;
  summary: string;
  highlights: string[];
}

export const releaseNotes: ReleaseNote[] = [
  {
    id: '2026-12-09-light-theme-ask-trial',
    date: '2026-12-09',
    title: 'Light theme, Ask your research and a 7-day Pro trial',
    summary: 'Pick how Resigna looks, ask questions across your research, and try Pro free.',
    highlights: [
      'New Light theme, with a Light / Dark / System setting in Settings > Appearance.',
      'Ask your research gives cited answers, and says so when there is not enough evidence.',
      'Try Pro free for 7 days: confirm your email with a code, no card needed.',
      'A first-run checklist and a Next step chip on Home, plus a short welcome for new sign-ins.',
    ],
  },
  {
    id: '2026-12-07-project-brief',
    date: '2026-12-07',
    title: 'Start projects like a researcher: the project brief',
    summary:
      'Tell Resigna what you want to understand, and your agent reads your research with that in mind.',
    highlights: [
      'New projects open a short guided brief: questions, the decision, your goal, methods and starting assumptions. Skip any step.',
      'Suggested observations show which brief question they answer, and, on Motif and Chorus, whether they support or contradict an assumption.',
      'Topics you mark off limits are kept out of what the agent reads.',
      'Each study can use the project brief or stand on its own goal and questions.',
    ],
  },
  {
    id: '2026-12-02-home-r-agent-trash',
    date: '2026-12-02',
    title: 'A new Home, R-Agent and project trash',
    summary: 'Ask about your research from Home, and delete projects you no longer need.',
    highlights: [
      'Home opens with R-Agent: ask a question and get answers with cited quotes.',
      'Archived projects can be deleted by owners and admins; they stay in Trash for 30 days.',
      'Dropdown lists and date pickers now match the rest of Resigna.',
    ],
  },
  {
    id: '2026-11-30-linear-layout',
    date: '2026-11-30',
    title: 'A denser layout, built for focus',
    summary: 'Pages now use the whole window, with tighter lists and details in a side panel.',
    highlights: [
      'Pages sit in one panel beside the sidebar, with actions in the header bar.',
      'Projects open on an Overview tab.',
      'Prefer the earlier layout? Choose Compact in Settings → Preferences.',
    ],
  },
  {
    id: '2026-11-30-knowledge-search',
    date: '2026-11-30',
    title: 'Search what you have learned',
    summary: 'Research search now finds insights, themes and quotes, not just sources.',
    highlights: [
      'Results open the insight or theme, or the quote highlighted in its source.',
      'Quotes from participants who withdrew consent are never shown.',
    ],
  },
  {
    id: '2026-11-30-overview',
    date: '2026-11-30',
    title: 'Overview, gaps and related research',
    summary: 'See research signals across projects, and where the evidence is thin.',
    highlights: [
      'Gap and contradiction cards point to what needs more research.',
      'Themes and insights show related research from other projects.',
    ],
  },
  {
    id: '2026-11-30-transcription',
    date: '2026-11-30',
    title: 'Transcribe meetings on your device',
    summary: 'Import Teams and Zoom transcripts, or transcribe a recording without uploading it.',
    highlights: [
      'Recordings stay on your device; only the transcript is saved.',
      'The free plan includes 120 transcription minutes a month.',
    ],
  },
];

export const latestRelease = releaseNotes[0];

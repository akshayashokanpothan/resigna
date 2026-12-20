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
    id: '2026-12-20-motif-on-paid-plans',
    date: '2026-12-20',
    title: 'Motif on every paid plan, and AI on by default',
    summary: 'Paid workspaces now get Motif automatically, with no switch to turn on.',
    highlights: [
      'Pro and Atlas workspaces, and trials, run on Motif automatically. Free stays on Resigna Basic.',
      'Allow AI in this workspace is now on by default for new workspaces. You can turn it off any time in Settings > AI.',
    ],
  },
  {
    id: '2026-12-15-meet-and-recording',
    date: '2026-12-15',
    title: 'Schedule on Google Meet and record in the browser',
    summary: 'Plan a session, schedule it, and capture it without leaving Resigna.',
    highlights: [
      'Schedule a session on Google Meet from a study, with themed date and time pickers.',
      'Record a session in the browser and transcribe it on your device.',
    ],
  },
  {
    id: '2026-12-14-guests-and-calendar',
    date: '2026-12-14',
    title: 'Project guests and upcoming Google meetings',
    summary: 'Share one project with people outside your workspace, for a set period.',
    highlights: [
      'Invite guests to a single project, with an access end date.',
      'Notes and edits now show who made them.',
      'Upcoming Google meetings appear from your calendar once you share it.',
    ],
  },
  {
    id: '2026-12-13-planner-and-deeper-thinking',
    date: '2026-12-13',
    title: 'Study planner, interview guide and deeper thinking',
    summary: 'Plan a study before you collect anything, and choose when the AI thinks harder.',
    highlights: [
      'A study planner that drafts an interview guide, test script or survey from your brief.',
      'Deeper thinking: heavier tasks can switch to Chorus, either asking you first or automatically.',
      'A Usage page in Settings shows your allowance this month.',
    ],
  },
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

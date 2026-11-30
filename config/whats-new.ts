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

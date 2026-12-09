export interface WelcomeSlide {
  id: 'idea' | 'how' | 'first';
  title: string;
  lead: string;
  points: { label: string; text: string }[];
}

/** The three first-visit slides. Plain text only; nothing here depends on the plan. */
export function welcomeSlides(firstName: string | undefined): WelcomeSlide[] {
  return [
    {
      id: 'idea',
      title: firstName ? `Welcome to Resigna, ${firstName}` : 'Welcome to Resigna',
      lead: 'Here is the whole idea in three lines:',
      points: [
        { label: '1', text: 'Add interviews and notes. We pull out the quotes.' },
        {
          label: '2',
          text: 'Group them into themes and draft insights, each linked to its evidence.',
        },
        { label: '3', text: 'Share a findings page your team can trust.' },
      ],
    },
    {
      id: 'how',
      title: 'How your research moves',
      lead: 'Five stages, and you can work on any of them at any time:',
      points: [
        { label: 'Collect', text: 'Interviews, notes, surveys and meetings.' },
        { label: 'Organize', text: 'Quotes, tags and participants.' },
        { label: 'Analyze', text: 'Themes and patterns.' },
        { label: 'Understand', text: 'Insights that link back to the evidence.' },
        { label: 'Act', text: 'Findings pages, opportunities and decisions.' },
      ],
    },
    {
      id: 'first',
      title: 'Your first move',
      lead: 'Home keeps a short Getting started guide with a Do it button for each step.',
      points: [
        { label: 'Next step', text: 'A small chip on Home always says what to do next.' },
        { label: 'Ask', text: 'R-Agent answers from your research, with the quotes it used.' },
        { label: 'Hide', text: 'Close the guide any time. You can bring it back from Home.' },
      ],
    },
  ];
}

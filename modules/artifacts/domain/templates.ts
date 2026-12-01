import type { TemplateType } from '../types/artifacts.types';

/**
 * The artifact templates (roadmap 6b and 6c). Every template is the same
 * engine: a name, a summary, and sections of lines that cite what they rest
 * on. A journey map adds stages (columns); its sections are the lanes (rows).
 */

export interface SectionDef {
  id: string;
  label: string;
  hint: string;
  /** What a line cites: insights, opportunities, or nothing (context lines). */
  cite: 'insight' | 'opportunity' | 'none';
  /** A quotes section: each line is one quote, cited and read live. */
  quotes?: boolean;
}

/** The columns a grid template puts its lines in (a journey map's stages, an opportunity map's themes). */
export interface ColumnsDef {
  /** "Stages", "Themes". */
  label: string;
  /** "stage", "theme": used in "Add stage", "Stage 1 name". */
  one: string;
  hint: string;
  /** The column for lines not placed in one. */
  none: string;
  /** What the rows are called, for screen readers: "Lane", "Priority". */
  rows: string;
  /** The columns a new one starts with. */
  defaults: string[];
}

export interface TemplateDef {
  type: TemplateType;
  label: string;
  /** "a persona", "a journey map"… for sentences. */
  article: string;
  description: string;
  newName: string;
  sections: SectionDef[];
  /** Grid templates: lines sit in columns (stored as the doc's stages). */
  stages?: ColumnsDef;
  /** How sections are laid out when read: a two-column grid or one column. */
  layout: 'grid' | 'stack' | 'journey';
}

const QUOTES: SectionDef = {
  id: 'quotes',
  label: 'Quotes',
  hint: 'Their own words. Each quote opens in its source.',
  cite: 'insight',
  quotes: true,
};

export const TEMPLATES: Record<TemplateType, TemplateDef> = {
  persona: {
    type: 'persona',
    label: 'Persona',
    article: 'a persona',
    description: 'Who you are designing for: goals, needs, pain points and behaviours.',
    newName: 'New persona',
    layout: 'grid',
    sections: [
      { id: 'goals', label: 'Goals', hint: 'What they are trying to get done.', cite: 'insight' },
      {
        id: 'needs',
        label: 'Needs',
        hint: 'What they need from a product or service to get there.',
        cite: 'insight',
      },
      {
        id: 'painPoints',
        label: 'Pain points',
        hint: 'What gets in their way or frustrates them.',
        cite: 'insight',
      },
      {
        id: 'behaviours',
        label: 'Behaviours',
        hint: 'What they do today, including habits and workarounds.',
        cite: 'insight',
      },
      QUOTES,
    ],
  },
  journey_map: {
    type: 'journey_map',
    label: 'Journey map',
    article: 'a journey map',
    description: 'What people do, think and run into at each stage, and where to help.',
    newName: 'New journey map',
    layout: 'journey',
    stages: {
      label: 'Stages',
      one: 'stage',
      hint: 'The steps of the journey, in order. They become the map’s columns.',
      none: 'No stage yet',
      rows: 'Lane',
      defaults: ['Before', 'During', 'After'],
    },
    sections: [
      { id: 'doing', label: 'Doing', hint: 'What they do at this stage.', cite: 'insight' },
      {
        id: 'thinking',
        label: 'Thinking and feeling',
        hint: 'What goes through their mind.',
        cite: 'insight',
      },
      {
        id: 'painPoints',
        label: 'Pain points',
        hint: 'What gets in their way here.',
        cite: 'insight',
      },
      {
        id: 'opportunities',
        label: 'Opportunities',
        hint: 'Where you could help, from your opportunities.',
        cite: 'opportunity',
      },
    ],
  },
  report: {
    type: 'report',
    label: 'Report',
    article: 'a report',
    description: 'The full write-up: why and how you researched, what you found, what to do.',
    newName: 'New report',
    layout: 'stack',
    sections: [
      {
        id: 'background',
        label: 'Background',
        hint: 'Why this research was done and what it set out to learn.',
        cite: 'none',
      },
      {
        id: 'method',
        label: 'How we did it',
        hint: 'Who took part and how the research was run.',
        cite: 'none',
      },
      {
        id: 'findings',
        label: 'Findings',
        hint: 'What you learned. Each finding cites its insights.',
        cite: 'insight',
      },
      {
        id: 'recommendations',
        label: 'Recommendations',
        hint: 'What to do next. Each one cites an opportunity.',
        cite: 'opportunity',
      },
      QUOTES,
    ],
  },
  summary: {
    type: 'summary',
    label: 'Summary',
    article: 'a summary',
    description: 'A one-page read: the top findings and the next steps.',
    newName: 'New summary',
    layout: 'stack',
    sections: [
      {
        id: 'findings',
        label: 'Key findings',
        hint: 'The few things everyone should know.',
        cite: 'insight',
      },
      {
        id: 'nextSteps',
        label: 'Next steps',
        hint: 'What happens now, from your opportunities.',
        cite: 'opportunity',
      },
      QUOTES,
    ],
  },
  opportunity_map: {
    type: 'opportunity_map',
    label: 'Opportunity map',
    article: 'an opportunity map',
    description: 'Your opportunities by theme and priority, each with the insights behind it.',
    newName: 'New opportunity map',
    layout: 'journey',
    stages: {
      label: 'Themes',
      one: 'theme',
      hint: 'The themes the opportunities come from. They become the map’s columns.',
      none: 'No theme',
      rows: 'Priority',
      defaults: [],
    },
    sections: [
      { id: 'now', label: 'Now', hint: 'Worth doing first.', cite: 'opportunity' },
      { id: 'next', label: 'Next', hint: 'Up after that.', cite: 'opportunity' },
      { id: 'later', label: 'Later', hint: 'Worth keeping in view.', cite: 'opportunity' },
      {
        id: 'unprioritised',
        label: 'Not prioritised yet',
        hint: 'Opportunities without a priority.',
        cite: 'opportunity',
      },
    ],
  },
};

export const TEMPLATE_LIST = Object.values(TEMPLATES);

/** The template of a type; anything unknown reads as a persona (the only 6b type). */
export const templateOf = (type: string): TemplateDef =>
  TEMPLATES[type as TemplateType] ?? TEMPLATES.persona;

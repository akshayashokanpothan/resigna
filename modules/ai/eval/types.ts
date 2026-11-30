/** A made-up study the eval runs every engine over. */
export interface EvalStudy {
  name: string;
  studyGoal: string;
  researchQuestions: string[];
  sources: {
    title: string;
    /** The participant's pseudonym. Turns spoken by anyone else are the researcher's. */
    participant: string;
    /** [speaker, text] in order. */
    turns: [string, string][];
  }[];
  expect: {
    /** Phrases a researcher would keep as quotes: each should land inside one. */
    quotes: string[];
    /** Text that must be flagged as personal data. */
    personalData: string[];
    /** Topics (or a word in them) that span two or more interviews. */
    patterns: string[];
  };
}

/** A rule a step broke: these must never happen, whatever the engine. */
export interface GroundingError {
  task: string;
  message: string;
}

export interface EvalReport {
  study: string;
  engine: string;
  counts: {
    quotes: number;
    personalData: number;
    tags: number;
    observations: number;
    themes: number;
    insights: number;
    patterns: number;
    gaps: number;
    contradictions: number;
  };
  /** Share of expected items found, 0 to 1. */
  recall: { quotes: number; personalData: number; patterns: number };
  missed: { quotes: string[]; personalData: string[]; patterns: string[] };
  /** The pattern topics found, for reading the report. */
  patterns: string[];
  errors: GroundingError[];
}

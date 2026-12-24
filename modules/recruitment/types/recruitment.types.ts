export type QuestionType = 'choice' | 'text';

export interface ScreenerQuestion {
  id: string;
  text: string;
  type: QuestionType;
  /** Choice questions: what people can pick. */
  options: string[];
  /** Choice questions: answers that count as a fit. Empty means any answer is fine. */
  accept: string[];
}

export type Fit = 'strong' | 'partial' | 'no';
export type ApplicantStatus = 'applied' | 'shortlisted' | 'invited' | 'booked' | 'declined';

export interface Screener {
  id: string;
  projectId: string;
  studyId: string;
  token: string;
  intro: string;
  consentText: string;
  questions: ScreenerQuestion[];
  status: 'open' | 'closed';
}

export interface Applicant {
  id: string;
  name: string;
  email: string;
  answers: Record<string, string>;
  fit: Fit;
  status: ApplicantStatus;
  createdAt: string;
}

/** What the public form needs, and nothing else. */
export interface PublicScreener {
  intro: string;
  consentText: string;
  questions: Pick<ScreenerQuestion, 'id' | 'text' | 'type' | 'options'>[];
}

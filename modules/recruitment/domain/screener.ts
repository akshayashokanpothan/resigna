import type {
  ApplicantStatus,
  Fit,
  PublicScreener,
  Screener,
  ScreenerQuestion,
} from '../types/recruitment.types';

export const MAX_QUESTIONS = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FIT_META: Record<Fit, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  strong: { label: 'Strong', tone: 'success' },
  partial: { label: 'Partial', tone: 'warning' },
  no: { label: 'No match', tone: 'neutral' },
};

export const STATUS_LABEL: Record<ApplicantStatus, string> = {
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  invited: 'Invited',
  booked: 'Booked',
  declined: 'Declined',
};

export function defaultConsentText(): string {
  return 'I agree to be contacted about this study. My answers are used only for this research and I can withdraw at any time.';
}

export function newQuestion(id: string): ScreenerQuestion {
  return { id, text: '', type: 'choice', options: ['Yes', 'No'], accept: ['Yes'] };
}

/** "Weekly, Daily" becomes ["Weekly", "Daily"]. */
export function splitList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Cleans questions before they are saved: drops empties, keeps accepted answers inside the options. */
export function cleanQuestions(questions: ScreenerQuestion[]): ScreenerQuestion[] {
  return questions
    .map((q): ScreenerQuestion | null => {
      const text = q.text.trim().slice(0, 300);
      if (!text) return null;
      if (q.type === 'text') return { id: q.id, text, type: 'text', options: [], accept: [] };
      const options = [...new Set(q.options.map((o) => o.trim()).filter(Boolean))].slice(0, 12);
      if (options.length < 2) return null;
      return {
        id: q.id,
        text,
        type: 'choice',
        options,
        accept: q.accept.filter((a) => options.includes(a)),
      };
    })
    .filter((q): q is ScreenerQuestion => q !== null)
    .slice(0, MAX_QUESTIONS);
}

/**
 * How well the answers match. Only choice questions with accepted answers count.
 * Strong = every counted question matches; partial = at least half; otherwise no match.
 */
export function scoreFit(questions: ScreenerQuestion[], answers: Record<string, string>): Fit {
  const scored = questions.filter((q) => q.type === 'choice' && q.accept.length > 0);
  if (scored.length === 0) return 'strong';
  const passed = scored.filter((q) => q.accept.includes(answers[q.id] ?? '')).length;
  if (passed === scored.length) return 'strong';
  return passed * 2 >= scored.length ? 'partial' : 'no';
}

export function toPublic(
  screener: Pick<Screener, 'intro' | 'consentText' | 'questions'>,
): PublicScreener {
  return {
    intro: screener.intro,
    consentText: screener.consentText,
    questions: screener.questions.map(({ id, text, type, options }) => ({
      id,
      text,
      type,
      options,
    })),
  };
}

export type Submission =
  | { ok: true; name: string; email: string; answers: Record<string, string> }
  | { ok: false; error: string };

/** Checks what came from the public form; never trusts it. */
export function validateSubmission(raw: unknown, questions: ScreenerQuestion[]): Submission {
  const r = (raw ?? {}) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const name = text(r.name, 200);
  if (!name) return { ok: false, error: 'Please enter your name.' };
  const email = text(r.email, 320);
  if (!EMAIL.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
  if (r.consent !== true) return { ok: false, error: 'Please tick the consent box to apply.' };
  const given = (r.answers ?? {}) as Record<string, unknown>;
  const answers: Record<string, string> = {};
  for (const q of questions) {
    const value = text(given[q.id], 1000);
    if (q.type === 'choice') {
      if (!q.options.includes(value)) return { ok: false, error: `Please answer: ${q.text}` };
    } else if (!value) {
      return { ok: false, error: `Please answer: ${q.text}` };
    }
    answers[q.id] = value;
  }
  return { ok: true, name, email, answers };
}

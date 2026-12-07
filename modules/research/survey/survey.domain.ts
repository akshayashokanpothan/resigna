import type { ParsedCsv } from './csv';

/**
 * Survey import (migration 0037): deciding what each column is, which answers
 * are worth keeping, and turning a survey into one source text with evidence
 * located by exact offsets. Pure functions; no network.
 */

export const MAX_ROWS = 5000;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_QUESTIONS = 200;

export type ColumnKind = 'open' | 'choice' | 'scale' | 'date' | 'respondent' | 'ignore';

export interface ColumnPlan {
  index: number;
  header: string;
  kind: ColumnKind;
  /** Looks like a name, email, phone or address column. Left out unless the researcher opts in. */
  personal: boolean;
}

export type Consent = 'granted' | 'limited' | 'not_granted';

export interface SurveyOptions {
  title: string;
  /** Answers with fewer words than this are not made into quotes. */
  minWords: number;
  /** Use only the first N respondents (null = all). */
  sampleRows: number | null;
  /** Hide emails and phone numbers in open answers. */
  maskContacts: boolean;
}

export const DEFAULT_OPTIONS: Omit<SurveyOptions, 'title'> = {
  minWords: 3,
  sampleRows: null,
  maskContacts: true,
};

const PERSONAL_HEADER =
  /\b(e-?mail|phone|mobile|cell|telephone|whatsapp|ip(\s*address)?|address|first\s*name|last\s*name|full\s*name|surname|your\s*name|name)\b/i;
const RESPONDENT_HEADER =
  /^(#|id|response\s*id|respondent(\s*id)?|submission\s*id|participant(\s*id)?|user\s*id)$/i;
const DATE_HEADER = /\b(date|time|timestamp|submitted|created)\b/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?<![\w.])(?:\+?\d[\d\s().-]{7,}\d)(?![\w.])/g;
const NOISE =
  /^(n\/?a|na|none|nil|no|nope|nothing|idk|dunno|-+|\.+|\?+|no comment|not applicable)$/i;

export const countWords = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

const nonEmpty = (values: string[]) => values.map((v) => v.trim()).filter((v) => v !== '');

function looksLikeContact(values: string[]): boolean {
  const sample = nonEmpty(values).slice(0, 50);
  if (sample.length === 0) return false;
  const hits = sample.filter(
    (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^\+?[\d\s().-]{8,}$/.test(v),
  );
  return hits.length / sample.length > 0.5;
}

/** A first guess for every column; the researcher can change each one. */
export function detectColumns(csv: ParsedCsv): ColumnPlan[] {
  return csv.headers.map((header, index) => {
    const values = nonEmpty(csv.rows.map((r) => r[index] ?? ''));
    const distinct = new Set(values);
    const personal = PERSONAL_HEADER.test(header) || looksLikeContact(values);
    const base = { index, header: header || `Column ${index + 1}`, personal };

    if (personal) return { ...base, kind: 'ignore' as const };
    if (RESPONDENT_HEADER.test(header)) return { ...base, kind: 'respondent' as const };
    if (values.length === 0) return { ...base, kind: 'ignore' as const };

    const dates = values.filter(
      (v) => !Number.isNaN(Date.parse(v)) && /\d{4}|\d{1,2}[/-]\d{1,2}/.test(v),
    );
    if (DATE_HEADER.test(header) && dates.length / values.length > 0.8) {
      return { ...base, kind: 'date' as const };
    }

    const numeric = values.every((v) => /^-?\d+(\.\d+)?$/.test(v));
    if (numeric && distinct.size <= 11) return { ...base, kind: 'scale' as const };

    const avgWords = values.reduce((n, v) => n + countWords(v), 0) / values.length;
    const avgLen = values.reduce((n, v) => n + v.length, 0) / values.length;
    const repeats =
      distinct.size <= Math.max(2, Math.ceil(values.length * 0.5)) && distinct.size <= 40;
    if (repeats && avgLen <= 30 && avgWords <= 4) return { ...base, kind: 'choice' as const };
    return { ...base, kind: 'open' as const };
  });
}

export const KIND_LABELS: Record<ColumnKind, string> = {
  open: 'Open text',
  choice: 'Choice',
  scale: 'Scale',
  date: 'Date',
  respondent: 'Respondent id',
  ignore: 'Ignore',
};

/** Marks emails and phone numbers so a researcher can hide them before import. */
export function maskContacts(text: string): string {
  return text.replace(EMAIL, '[email]').replace(PHONE, '[phone]');
}

export function hasContact(text: string): boolean {
  EMAIL.lastIndex = 0;
  PHONE.lastIndex = 0;
  return EMAIL.test(text) || PHONE.test(text);
}

/** Whether an open answer is worth keeping as a quote. */
export function keepAnswer(answer: string, minWords: number): boolean {
  const a = answer.trim();
  if (!a || NOISE.test(a)) return false;
  return countWords(a) >= minWords;
}

export const respondentCode = (n: number): string => `R-${String(n).padStart(3, '0')}`;

/** Code points, the unit the database counts offsets in. */
const cpLength = (s: string): number => Array.from(s).length;

export interface BuiltQuestion {
  ordinal: number;
  question: string;
  kind: 'open' | 'choice' | 'scale' | 'date';
}
export interface BuiltResponse {
  row: number;
  code: string;
  answers: Record<string, string>;
  idHash?: string;
}
export interface BuiltEvidence {
  content: string;
  start: number;
  end: number;
  speaker: string;
}
export interface BuiltSurvey {
  contentText: string;
  questions: BuiltQuestion[];
  responses: BuiltResponse[];
  evidence: BuiltEvidence[];
  stats: {
    respondents: number;
    openAnswers: number;
    kept: number;
    skipped: number;
    withContacts: number;
  };
}

/**
 * Composes the source text and the rows to store. Each kept open answer is
 * written as "R-014: answer" under its question, and the evidence points at
 * the answer's exact characters. Ignored and personal columns are left out of
 * everything. idHashes (by row) come from the caller, because hashing is async.
 */
export function buildSurvey(
  csv: ParsedCsv,
  columns: ColumnPlan[],
  options: SurveyOptions,
  idHashes: Map<number, string> = new Map(),
): BuiltSurvey {
  const used = columns.filter((c) => c.kind !== 'ignore' && c.kind !== 'respondent');
  const rows = csv.rows.slice(0, options.sampleRows ?? MAX_ROWS);
  const questions: BuiltQuestion[] = used.map((c, ordinal) => ({
    ordinal,
    question: c.header.slice(0, 1000),
    kind: c.kind as BuiltQuestion['kind'],
  }));

  const responses: BuiltResponse[] = rows.map((r, i) => {
    const answers: Record<string, string> = {};
    used.forEach((c, ordinal) => {
      const v = (r[c.index] ?? '').trim();
      if (v === '') return;
      answers[String(ordinal)] = c.kind === 'open' && options.maskContacts ? maskContacts(v) : v;
    });
    const hash = idHashes.get(i);
    return { row: i + 1, code: respondentCode(i + 1), answers, ...(hash ? { idHash: hash } : {}) };
  });

  let text = `Survey: ${options.title.trim()}\n`;
  let cursor = cpLength(text);
  const evidence: BuiltEvidence[] = [];
  const stats = { respondents: rows.length, openAnswers: 0, kept: 0, skipped: 0, withContacts: 0 };
  const append = (s: string) => {
    text += s;
    cursor += cpLength(s);
  };

  questions.forEach((q) => {
    if (q.kind !== 'open') return;
    append(`\nQ${q.ordinal + 1}. ${q.question.replace(/\s+/g, ' ').trim()}\n`);
    responses.forEach((resp) => {
      const answer = resp.answers[String(q.ordinal)];
      if (answer === undefined) return;
      stats.openAnswers++;
      const original = rows[resp.row - 1]?.[used[q.ordinal]!.index] ?? '';
      if (hasContact(original)) stats.withContacts++;
      if (!keepAnswer(answer, options.minWords)) {
        stats.skipped++;
        return;
      }
      const prefix = `${resp.code}: `;
      append(prefix);
      const start = cursor;
      append(answer);
      evidence.push({ content: answer, start, end: cursor, speaker: resp.code });
      append('\n');
      stats.kept++;
    });
  });

  return { contentText: text, questions, responses, evidence, stats };
}

/** Counts of each answer to a choice or scale question, most common first. */
export function distribution(
  responses: { answers: Record<string, string> }[],
  ordinal: number,
): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of responses) {
    const v = r.answers[String(ordinal)];
    if (v === undefined) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort(
      (a, b) => b.count - a.count || a.value.localeCompare(b.value, undefined, { numeric: true }),
    );
}

/** Respondents who gave a particular answer (for "only people who chose Weekly"). */
export function respondentsWhere<T extends { answers: Record<string, string> }>(
  responses: T[],
  ordinal: number,
  value: string,
): T[] {
  return responses.filter((r) => r.answers[String(ordinal)] === value);
}

export async function hashId(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.trim());
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

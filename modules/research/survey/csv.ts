/**
 * A small CSV reader for survey exports (Google Forms, Typeform, SurveyMonkey,
 * Excel "Save as CSV"). Handles a leading byte-order mark, quoted fields with
 * commas and line breaks, doubled quotes, and comma, semicolon or tab
 * separators. Pure, so it can be tested with awkward files.
 */

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  delimiter: ',' | ';' | '\t';
}

const DELIMITERS = [',', ';', '\t'] as const;

/** The separator used most on the first line outside quotes. */
export function detectDelimiter(text: string): ParsedCsv['delimiter'] {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let inQuotes = false;
  for (const ch of text.slice(0, 20000)) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && counts.has(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let best: ParsedCsv['delimiter'] = ',';
  for (const d of DELIMITERS) if ((counts.get(d) ?? 0) > (counts.get(best) ?? 0)) best = d;
  return best;
}

export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^﻿/, '');
  const delimiter = detectDelimiter(text);
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let inQuotes = false;
  let sawAny = false;

  const endField = () => {
    record.push(field);
    field = '';
  };
  const endRecord = () => {
    endField();
    // A line with nothing in it is not a respondent.
    if (record.some((f) => f.trim() !== '')) records.push(record);
    record = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    sawAny = true;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      endField();
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRecord();
    } else {
      field += ch;
    }
  }
  if (sawAny && (field !== '' || record.length > 0)) endRecord();

  const [head = [], ...rows] = records;
  const headers = head.map((h) => h.trim());
  // Short rows are padded and long rows cut, so every row lines up with the headers.
  const fixed = rows.map((r) => headers.map((_, n) => r[n] ?? ''));
  return { headers, rows: fixed, delimiter };
}

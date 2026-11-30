import {
  cuesToText,
  csvToText,
  normalizeWhitespace,
  pagesToText,
  parseCues,
  parseMeetingTranscript,
  type NormalizedText,
} from './formats';
import { segmentPlainText } from './segment';

/**
 * Turns whatever a source holds into its reading text and segments. Pure: file
 * bytes are read by extract.server.ts first.
 */

export const NORMALIZER_VERSION = '2';

export type SourceFormat = 'plain' | 'vtt' | 'srt' | 'csv' | 'pdf' | 'docx';

export interface NormalizedSource extends NormalizedText {
  format: SourceFormat;
  normalizer: string;
  normalizerVersion: string;
}

export function formatFor(
  filename: string | null,
  mimeType: string | null,
  text?: string | null,
): SourceFormat {
  const ext = filename?.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'pdf';
  if (
    ext === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
    return 'docx';
  if (ext === 'vtt' || mimeType === 'text/vtt') return 'vtt';
  if (ext === 'srt' || mimeType === 'application/x-subrip') return 'srt';
  if (ext === 'csv' || mimeType === 'text/csv') return 'csv';
  // Pasted subtitles still read as subtitles.
  if (text && /^\s*(WEBVTT|1\s*\n\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->)/.test(text)) {
    return text.trimStart().startsWith('WEBVTT') ? 'vtt' : 'srt';
  }
  return 'plain';
}

/** Text formats: the stored text is the file's text. */
export function normalizeText(format: SourceFormat, raw: string): NormalizedSource {
  const result = (normalizer: string, n: NormalizedText): NormalizedSource => ({
    ...n,
    format,
    normalizer,
    normalizerVersion: NORMALIZER_VERSION,
  });
  if (format === 'vtt' || format === 'srt') {
    const cues = parseCues(raw);
    if (cues.length > 0) return result(`${format}-cues`, cuesToText(cues));
  }
  if (format === 'csv') {
    const csv = csvToText(raw);
    if (csv.segments.length > 0) return result('csv-rows', csv);
  }
  const meeting = parseMeetingTranscript(raw);
  if (meeting) return result('meeting-transcript', cuesToText(meeting));
  const text = normalizeWhitespace(raw);
  return result('plain-text', { text, segments: segmentPlainText(text) });
}

/** PDF: one string per page. */
export function normalizePdfPages(pages: string[]): NormalizedSource {
  const joined = pagesToText(pages);
  // A transcript exported to PDF still gets speaker turns.
  const turns = segmentPlainText(joined.text);
  const useTurns = turns.some((s) => s.kind === 'turn');
  return {
    text: joined.text,
    segments: useTurns ? turns : joined.segments,
    format: 'pdf',
    normalizer: 'pdf-text',
    normalizerVersion: NORMALIZER_VERSION,
  };
}

/** Word: the document's raw text, paragraphs or turns. */
export function normalizeDocxText(raw: string): NormalizedSource {
  // Teams and Meet transcripts are usually saved as Word documents.
  const meeting = parseMeetingTranscript(raw);
  if (meeting) {
    return {
      ...cuesToText(meeting),
      format: 'docx',
      normalizer: 'docx-meeting-transcript',
      normalizerVersion: NORMALIZER_VERSION,
    };
  }
  const text = normalizeWhitespace(raw);
  return {
    text,
    segments: segmentPlainText(text),
    format: 'docx',
    normalizer: 'docx-text',
    normalizerVersion: NORMALIZER_VERSION,
  };
}

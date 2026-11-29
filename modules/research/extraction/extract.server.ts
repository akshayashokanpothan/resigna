import 'server-only';
import { normalizeDocxText, normalizePdfPages, type NormalizedSource } from './normalize';

/** Reading text out of binary files. Server only: these libraries need Node. */

export class ExtractionError extends Error {}

export async function extractPdf(bytes: Uint8Array): Promise<NormalizedSource> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(bytes);
    const result = await extractText(pdf, { mergePages: false });
    pages = result.text as string[];
  } catch (error) {
    throw new ExtractionError(
      `Could not read this PDF${error instanceof Error && /password/i.test(error.message) ? ' because it is password protected' : ''}.`,
      { cause: error },
    );
  }
  const normalized = normalizePdfPages(pages);
  if (!normalized.text) {
    throw new ExtractionError(
      'This PDF has no selectable text (it may be a scan). Text recognition for scans is not supported yet.',
    );
  }
  return normalized;
}

export async function extractDocx(bytes: Uint8Array): Promise<NormalizedSource> {
  const mammoth = await import('mammoth');
  let raw: string;
  try {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    raw = result.value;
  } catch (error) {
    throw new ExtractionError('Could not read this Word file. Is it a .docx document?', {
      cause: error,
    });
  }
  const normalized = normalizeDocxText(raw);
  if (!normalized.text) throw new ExtractionError('This Word file has no text.');
  return normalized;
}

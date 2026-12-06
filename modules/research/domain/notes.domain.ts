/**
 * Researcher notes: turning what a researcher pasted into note lines.
 *
 * Off ("My notes have timestamps" unticked): every non-empty line is one note
 * about the whole interview.
 * On: a line that starts with a time starts a note anchored to that moment in
 * the transcript; lines without a time continue the note above them.
 *
 * Accepted times at the start of a line: `12:40`, `1:02:15`, `[12:40]`,
 * `(12:40)`, optionally followed by `-`, `–`, `—` or `:`. Two parts are
 * minutes:seconds (minutes may pass 59, so `75:30` is 75 minutes); three parts
 * are hours:minutes:seconds. Seconds and, in three parts, minutes must be under 60.
 */

export const MAX_NOTE_LENGTH = 4000;
export const MAX_NOTES_LENGTH = 100_000;

export interface NoteLine {
  content: string;
  /** Milliseconds from the start, or null when the note has no time. */
  tsMs: number | null;
}

const TIME_AT_START =
  /^\s*(?:\[\s*(\d{1,3}(?::\d{1,2}){1,2})\s*\]|\(\s*(\d{1,3}(?::\d{1,2}){1,2})\s*\)|(\d{1,3}(?::\d{1,2}){1,2}))(?=[\s\-–—:]|$)[\s\-–—:]*/;

const BULLET = /^\s*(?:[-*•]\s+)/;

/** `12:40` → 760000. Null when it isn't a valid time. */
export function parseClock(value: string): number | null {
  const parts = value.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = parts as [number, number];
    if (s >= 60) return null;
    return (m * 60 + s) * 1000;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts as [number, number, number];
    if (m >= 60 || s >= 60) return null;
    return (h * 3600 + m * 60 + s) * 1000;
  }
  return null;
}

/** `760000` → `12:40`; with hours `1:02:15`. */
export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function timeOf(line: string): { tsMs: number; rest: string } | null {
  const match = TIME_AT_START.exec(line);
  if (!match) return null;
  const tsMs = parseClock((match[1] ?? match[2] ?? match[3])!);
  if (tsMs === null) return null;
  return { tsMs, rest: line.slice(match[0].length).trim() };
}

function clip(text: string): string {
  return text.length > MAX_NOTE_LENGTH ? text.slice(0, MAX_NOTE_LENGTH) : text;
}

export function parseNotes(text: string, haveTimestamps: boolean): NoteLine[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: NoteLine[] = [];

  for (const raw of lines) {
    if (!raw.trim()) continue;
    if (!haveTimestamps) {
      out.push({ content: clip(raw.replace(BULLET, '').trim()), tsMs: null });
      continue;
    }
    const timed = timeOf(raw);
    if (timed) {
      // A time with no words after it is skipped; there is nothing to note.
      if (timed.rest) out.push({ content: clip(timed.rest), tsMs: timed.tsMs });
      continue;
    }
    const plain = raw.replace(BULLET, '').trim();
    const last = out[out.length - 1];
    if (last) last.content = clip(`${last.content}\n${plain}`);
    else out.push({ content: clip(plain), tsMs: null });
  }
  return out.filter((l) => l.content.length > 0);
}

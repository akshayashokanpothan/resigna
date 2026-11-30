/**
 * Turns what the speech model heard into a WebVTT transcript, which Resigna
 * already reads into timed segments. Pure, so it is unit tested.
 */

export interface HeardChunk {
  /** Seconds from the start of the recording. */
  start: number;
  end: number | null;
  text: string;
}

function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms % 1000, 3)}`;
}

/** Noise the model writes for silence or music, not words anyone said. */
const NOT_SPEECH =
  /^[\s.…,!?-]*$|^\s*[[(](?:music|silence|blank_audio|inaudible|applause|laughter|no speech)[\])]\s*$/i;

export function chunksToVtt(chunks: HeardChunk[]): string {
  const cues: string[] = [];
  let lastText = '';
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i]!;
    const text = c.text.replace(/\s+/g, ' ').trim();
    // Skip noise and the model repeating itself word for word.
    if (NOT_SPEECH.test(text) || text === lastText) continue;
    lastText = text;
    const next = chunks[i + 1]?.start;
    const end = Math.max(c.start + 0.5, c.end ?? next ?? c.start + 2);
    cues.push(`${stamp(c.start)} --> ${stamp(end)}\n${text}`);
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/** "45:12" or "1:02:03" for a length in seconds. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

import { describe, expect, it } from 'vitest';
import {
  captureErrorMessage,
  extensionFor,
  formatClock,
  pickMimeType,
  recordingFileName,
} from './recorder';

describe('recorder helpers', () => {
  it('picks the first supported format', () => {
    expect(pickMimeType((m) => m === 'audio/webm')).toBe('audio/webm');
    expect(pickMimeType((m) => m.startsWith('audio/mp4'))).toBe('audio/mp4');
    expect(pickMimeType(() => false)).toBeNull();
  });
  it('maps formats to file extensions', () => {
    expect(extensionFor('audio/mp4')).toBe('m4a');
    expect(extensionFor('audio/ogg;codecs=opus')).toBe('ogg');
    expect(extensionFor('audio/webm;codecs=opus')).toBe('webm');
  });
  it('formats the clock', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(75)).toBe('01:15');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(-4)).toBe('00:00');
  });
  it('names the file from the time', () => {
    expect(recordingFileName('audio/webm', new Date('2026-12-15T04:00:00Z'))).toBe(
      'Recording 2026-12-15 0930.webm',
    );
  });
  it('explains capture errors in plain words', () => {
    expect(captureErrorMessage({ name: 'NotAllowedError' })).toMatch(/Allow it/);
    expect(captureErrorMessage({ name: 'NotFoundError' })).toMatch(/No microphone/);
    expect(captureErrorMessage(new Error('x'))).toMatch(/Could not start/);
  });
});

import { describe, expect, it } from 'vitest';
import { markedWords } from './supabase-knowledge.repository';

describe('markedWords', () => {
  it('reads the shared words the database marked, once each, in order', () => {
    expect(
      markedWords('[[Reminder]]. People ask for a better [[text]] [[reminder]] by [[Text]].'),
    ).toEqual(['reminder', 'text']);
    expect(markedWords('Nothing shared here.')).toEqual([]);
  });
});

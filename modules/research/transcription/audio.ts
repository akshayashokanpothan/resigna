/** The rate the speech model listens at. */
export const SPEECH_SAMPLE_RATE = 16_000;

/**
 * Decodes an audio or video file into 16 kHz mono samples, in the browser.
 * The browser resamples while decoding; channels are averaged.
 */
export async function decodeRecording(
  file: File,
): Promise<{ audio: Float32Array; seconds: number }> {
  const bytes = await file.arrayBuffer();
  const context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
  try {
    const buffer = await context.decodeAudioData(bytes);
    const audio = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const channel = buffer.getChannelData(c);
      for (let i = 0; i < channel.length; i++) audio[i]! += channel[i]! / buffer.numberOfChannels;
    }
    return { audio, seconds: buffer.duration };
  } finally {
    void context.close();
  }
}

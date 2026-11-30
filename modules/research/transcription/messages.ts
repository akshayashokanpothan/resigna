import type { HeardChunk } from './vtt';

/** Messages between the page and the transcription worker. */

export interface TranscribeRequest {
  type: 'run';
  audio: Float32Array;
  model: string;
  /** Serve the model from this path on Resigna instead of the model hub (tests). */
  localModelPath: string | null;
  wasmPath: string;
}

export type TranscribeEvent =
  | { type: 'model-progress'; loaded: number; total: number }
  | { type: 'model-ready' }
  | { type: 'progress'; doneSeconds: number }
  | { type: 'done'; chunks: HeardChunk[] }
  | { type: 'error'; message: string };

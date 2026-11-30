/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers';
import { SPEECH_SAMPLE_RATE } from './audio';
import type { TranscribeEvent, TranscribeRequest } from './messages';
import type { HeardChunk } from './vtt';

/**
 * Runs the speech model off the main thread so the page stays responsive.
 * The recording stays in this browser: only the model files are downloaded.
 */

/** The recording is read in blocks so the page can show how far along it is. */
const BLOCK_SECONDS = 120;

const post = (event: TranscribeEvent) => (self as unknown as Worker).postMessage(event);

type Recognizer = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ text: string; chunks?: { timestamp: [number, number | null]; text: string }[] }>;

let loaded: { model: string; run: Recognizer } | null = null;

async function load(request: TranscribeRequest): Promise<Recognizer> {
  if (loaded?.model === request.model) return loaded.run;
  if (request.localModelPath) {
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = request.localModelPath;
  }
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string } };
  if (onnx.wasm) onnx.wasm.wasmPaths = request.wasmPath;

  const files = new Map<string, { loaded: number; total: number }>();
  const run = (await pipeline('automatic-speech-recognition', request.model, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== 'progress' || !p.file || !p.total) return;
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
      let sum = 0;
      let total = 0;
      for (const f of files.values()) {
        sum += f.loaded;
        total += f.total;
      }
      post({ type: 'model-progress', loaded: sum, total });
    },
  })) as unknown as Recognizer;
  loaded = { model: request.model, run };
  return run;
}

self.onmessage = async (e: MessageEvent<TranscribeRequest>) => {
  if (e.data.type !== 'run') return;
  try {
    const run = await load(e.data);
    post({ type: 'model-ready' });
    const { audio } = e.data;
    const block = BLOCK_SECONDS * SPEECH_SAMPLE_RATE;
    const chunks: HeardChunk[] = [];
    for (let at = 0; at < audio.length; at += block) {
      const part = audio.subarray(at, Math.min(at + block, audio.length));
      const offset = at / SPEECH_SAMPLE_RATE;
      const out = await run(part, {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      for (const c of out.chunks ?? [{ timestamp: [0, null] as [number, null], text: out.text }]) {
        chunks.push({
          start: offset + (c.timestamp[0] ?? 0),
          end: c.timestamp[1] == null ? null : offset + c.timestamp[1],
          text: c.text,
        });
      }
      post({ type: 'progress', doneSeconds: (at + part.length) / SPEECH_SAMPLE_RATE });
    }
    post({ type: 'done', chunks });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};

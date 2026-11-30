'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import {
  TranscriptionLimitError,
  loadTranscriptionAllowance,
  overLimitMessage,
  recordTranscription,
} from './allowance';
import { decodeRecording } from './audio';
import type { TranscribeEvent, TranscribeRequest } from './messages';
import { chunksToVtt, formatDuration } from './vtt';

/**
 * Transcribes a recording on this device, step by step, like an AI run:
 * read the recording, load the speech model, transcribe, ready to add.
 */

/** English speech model, about 80 MB, cached by the browser after the first use. */
export const SPEECH_MODEL = process.env.NEXT_PUBLIC_SPEECH_MODEL || 'Xenova/whisper-base.en';
const LOCAL_MODEL_PATH = process.env.NEXT_PUBLIC_SPEECH_MODEL_PATH || null;

export type StepState = 'pending' | 'running' | 'done' | 'failed';
export interface TranscriptionStep {
  id: 'model' | 'read' | 'transcribe' | 'ready';
  label: string;
  state: StepState;
  detail?: string;
}

export interface TranscriptionState {
  status: 'idle' | 'running' | 'done' | 'failed';
  steps: TranscriptionStep[];
  /** WebVTT transcript, once done. */
  transcript: string | null;
  words: number;
  error: string | null;
  /** False when trying again can't help, e.g. no free minutes left. */
  canRetry: boolean;
}

const STEPS: TranscriptionStep[] = [
  { id: 'read', label: 'Reading the recording', state: 'pending' },
  { id: 'model', label: 'Loading the speech model', state: 'pending' },
  { id: 'transcribe', label: 'Transcribing on this device', state: 'pending' },
  { id: 'ready', label: 'Ready to add', state: 'pending' },
];

const IDLE: TranscriptionState = {
  status: 'idle',
  steps: STEPS,
  transcript: null,
  words: 0,
  error: null,
  canRetry: true,
};

const mb = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

/** Free-plan minutes for the project's workspace (migration 0014). */
export function useTranscriptionAllowance(projectId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.research.transcriptionAllowance(projectId),
    queryFn: () => loadTranscriptionAllowance(createBrowserSupabaseClient(), projectId),
    enabled,
  });
}

export function useTranscription(projectId: string) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<TranscriptionState>(IDLE);
  const workerRef = useRef<Worker | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    stop();
    setState(IDLE);
  }, [stop]);

  const step = (id: TranscriptionStep['id'], patch: Partial<TranscriptionStep>) =>
    setState((s) => ({
      ...s,
      steps: s.steps.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));

  const fail = (message: string, canRetry = true) =>
    setState((s) => ({
      ...s,
      status: 'failed',
      error: message,
      canRetry,
      steps: s.steps.map((x) => (x.state === 'running' ? { ...x, state: 'failed' } : x)),
    }));

  const start = useCallback(
    async (file: File) => {
      stop();
      setState({ ...IDLE, status: 'running', steps: STEPS.map((s) => ({ ...s })) });

      // Decode first: it is quick, and a file the browser can't play fails early.
      step('read', { state: 'running' });
      let decoded: { audio: Float32Array; seconds: number };
      try {
        decoded = await decodeRecording(file);
      } catch {
        step('read', { state: 'failed' });
        fail(
          'This browser could not read the recording. Try an .mp3, .m4a, .wav, .mp4 or .webm file.',
        );
        return;
      }
      // The free plan has a monthly allowance; check it before any work starts.
      const supabase = createBrowserSupabaseClient();
      const allowanceKey = queryKeys.research.transcriptionAllowance(projectId);
      try {
        const allowance = await loadTranscriptionAllowance(supabase, projectId);
        queryClient.setQueryData(allowanceKey, allowance);
        const over = overLimitMessage(allowance, decoded.seconds);
        if (over) {
          step('read', { state: 'failed', detail: `${formatDuration(decoded.seconds)} of audio.` });
          fail(over, false);
          return;
        }
      } catch {
        step('read', { state: 'failed' });
        fail('Could not check your transcription minutes. Check your connection and try again.');
        return;
      }

      const length = formatDuration(decoded.seconds);
      step('read', { state: 'done', detail: `${length} of audio, read on this device.` });
      step('model', { state: 'running', detail: 'First time only, then this browser keeps it.' });

      // Bundled into public/transcriber by scripts/build-transcriber.mjs.
      const worker = new Worker('/transcriber/worker.js', { type: 'module' });
      workerRef.current = worker;
      worker.onerror = () => fail('Transcription stopped unexpectedly. Try again.');
      worker.onmessage = async (e: MessageEvent<TranscribeEvent>) => {
        const event = e.data;
        if (event.type === 'model-progress') {
          step('model', {
            detail: `Downloading ${mb(event.loaded)} of ${mb(event.total)}. First time only, then this browser keeps it.`,
          });
        } else if (event.type === 'model-ready') {
          step('model', { state: 'done', detail: 'Runs in this browser. Nothing is uploaded.' });
          step('transcribe', { state: 'running', detail: `0:00 of ${length} done.` });
        } else if (event.type === 'progress') {
          step('transcribe', {
            detail: `${formatDuration(Math.min(event.doneSeconds, decoded.seconds))} of ${length} done.`,
          });
        } else if (event.type === 'done') {
          const transcript = chunksToVtt(event.chunks);
          const words = event.chunks
            .map((c) => c.text.trim())
            .join(' ')
            .split(/\s+/)
            .filter(Boolean).length;
          stop();
          if (words === 0) {
            step('transcribe', { state: 'failed' });
            fail('No speech was found in this recording.');
            return;
          }
          // Count the minutes; the server refuses if another recording used them meanwhile.
          try {
            const allowance = await recordTranscription(supabase, projectId, decoded.seconds);
            queryClient.setQueryData(allowanceKey, allowance);
          } catch (err) {
            step('transcribe', { state: 'failed' });
            if (err instanceof TranscriptionLimitError) {
              void queryClient.invalidateQueries({ queryKey: allowanceKey });
              fail(
                'Your workspace ran out of free transcription minutes while this recording was being transcribed. The paid plan has no limit.',
                false,
              );
            } else {
              fail(
                'Could not save your transcription minutes. Check your connection and try again.',
              );
            }
            return;
          }
          step('transcribe', { state: 'done', detail: `${length} of ${length} done.` });
          setState((s) => ({
            ...s,
            status: 'done',
            transcript,
            words,
            steps: s.steps.map((x) =>
              x.id === 'ready'
                ? {
                    ...x,
                    state: 'done',
                    detail: `${words.toLocaleString('en-US')} words with times. The recording never left this device.`,
                  }
                : x,
            ),
          }));
        } else if (event.type === 'error') {
          stop();
          fail(`Transcription failed: ${event.message}`);
        }
      };
      const request: TranscribeRequest = {
        type: 'run',
        audio: decoded.audio,
        model: SPEECH_MODEL,
        localModelPath: LOCAL_MODEL_PATH,
        wasmPath: '/transcriber/ort/',
      };
      worker.postMessage(request, [decoded.audio.buffer]);
    },
    [stop, projectId, queryClient],
  );

  return { state, start, reset };
}

'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { captureErrorMessage, pickMimeType, recordingFileName } from './recorder';

export type RecorderStatus = 'idle' | 'starting' | 'recording' | 'paused';

export interface RecorderApi {
  status: RecorderStatus;
  seconds: number;
  error: string | null;
  /** Only the microphone can be recorded where this is false (e.g. no MediaRecorder). */
  supported: boolean;
  /** Capturing a shared tab's audio works in Chrome and Edge only. */
  tabAudioSupported: boolean;
  start: (opts: { includeTabAudio: boolean }) => Promise<void>;
  pause: () => void;
  resume: () => void;
  /** Stops and hands back the recording as a file. */
  stop: () => Promise<File | null>;
  discard: () => void;
}

const hasRecorder = () => typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';
const noSubscribe = () => () => undefined;
const canTabAudio = () =>
  hasRecorder() && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;

/** Records the microphone, and optionally the audio of a shared browser tab (the call), in this browser. */
export function useRecorder(): RecorderApi {
  // Browser support is only known on the client; the server and first paint say "not yet".
  const supported = useSyncExternalStore(noSubscribe, hasRecorder, () => false);
  const tabAudioSupported = useSyncExternalStore(noSubscribe, canTabAudio, () => false);
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const streams = useRef<MediaStream[]>([]);
  const audioContext = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams.current = [];
    void audioContext.current?.close().catch(() => undefined);
    audioContext.current = null;
    recorder.current = null;
  }, []);

  useEffect(() => release, [release]);

  const tick = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  };

  const start = useCallback<RecorderApi['start']>(
    async ({ includeTabAudio }) => {
      setError(null);
      if (!hasRecorder()) {
        setError('This browser cannot record. Try Chrome, Edge or Safari.');
        return;
      }
      setStatus('starting');
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        streams.current.push(mic);
        let source: MediaStream = mic;
        if (includeTabAudio) {
          const display = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          streams.current.push(display);
          if (display.getAudioTracks().length === 0) {
            throw Object.assign(new Error('no tab audio'), { name: 'NoTabAudio' });
          }
          // Mix the call and the microphone into one track.
          const ctx = new AudioContext();
          audioContext.current = ctx;
          const out = ctx.createMediaStreamDestination();
          ctx.createMediaStreamSource(mic).connect(out);
          ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(out);
          source = out.stream;
          // The picture is not needed; stop it so only audio is kept.
          display.getVideoTracks().forEach((t) => t.stop());
        }
        const mime = pickMimeType((m) => MediaRecorder.isTypeSupported(m));
        const rec = new MediaRecorder(source, mime ? { mimeType: mime } : undefined);
        chunks.current = [];
        rec.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.current.push(e.data);
        };
        recorder.current = rec;
        rec.start(1000);
        setSeconds(0);
        setStatus('recording');
        tick();
      } catch (e) {
        release();
        setStatus('idle');
        setError(
          (e as { name?: string }).name === 'NoTabAudio'
            ? 'No audio was shared. Choose a browser tab and tick “Also share tab audio”.'
            : captureErrorMessage(e),
        );
      }
    },
    [release],
  );

  const pause = useCallback(() => {
    if (recorder.current?.state !== 'recording') return;
    recorder.current.pause();
    if (timer.current) clearInterval(timer.current);
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    if (recorder.current?.state !== 'paused') return;
    recorder.current.resume();
    tick();
    setStatus('recording');
  }, []);

  const stop = useCallback(async () => {
    const rec = recorder.current;
    if (!rec) return null;
    const mime = rec.mimeType || 'audio/webm';
    const finished = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });
    if (rec.state !== 'inactive') rec.stop();
    await finished;
    const blob = new Blob(chunks.current, { type: mime });
    chunks.current = [];
    release();
    setStatus('idle');
    return blob.size > 0 ? new File([blob], recordingFileName(mime), { type: mime }) : null;
  }, [release]);

  const discard = useCallback(() => {
    const rec = recorder.current;
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
    }
    chunks.current = [];
    release();
    setStatus('idle');
    setSeconds(0);
  }, [release]);

  return {
    status,
    seconds,
    error,
    supported,
    tabAudioSupported,
    start,
    pause,
    resume,
    stop,
    discard,
  };
}

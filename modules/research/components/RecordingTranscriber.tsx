'use client';

import { useRef, useState } from 'react';
import { Check, Circle, Clock, FileAudio, Loader2, ShieldCheck, X } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import { RecorderPanel } from './RecorderPanel';
import { formatBytes } from '../domain/research.domain';
import { allowanceSummary, type TranscriptionAllowance } from '../transcription/allowance';
import type { TranscriptionState } from '../transcription/use-transcription';

export const MAX_RECORDING_BYTES = 1024 * 1024 * 1024;
const ACCEPT = 'audio/*,video/*,.mp3,.m4a,.wav,.mp4,.webm,.mov,.ogg';

interface RecordingTranscriberProps {
  file: File | null;
  onFile: (file: File | null) => void;
  state: TranscriptionState;
  onStart: () => void;
  error?: string | null;
  /** Monthly minutes for the workspace; null while loading. */
  allowance?: TranscriptionAllowance | null;
}

/** Choose a recording and transcribe it on this device, step by step. */
export function RecordingTranscriber({
  file,
  onFile,
  state,
  onStart,
  error,
  allowance = null,
}: RecordingTranscriberProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const running = state.status === 'running';

  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    const media =
      /^(audio|video)\//.test(chosen.type) ||
      /\.(mp3|m4a|wav|mp4|webm|mov|ogg)$/i.test(chosen.name);
    if (!media) {
      setFileError('Choose an audio or video recording.');
      return;
    }
    if (chosen.size > MAX_RECORDING_BYTES) {
      setFileError('Recordings up to 1 GB can be transcribed.');
      return;
    }
    setFileError(null);
    onFile(chosen);
  };

  const shownError = fileError ?? error ?? null;

  return (
    <div className="flex flex-col gap-3 pt-4">
      {!file ? (
        <label
          htmlFor="source-recording"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            choose(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-8 text-center',
            'transition-colors duration-fast ease-standard focus-within:outline focus-within:outline-2 focus-within:outline-focus',
            isDragging
              ? 'border-accent bg-accent-subtle'
              : shownError
                ? 'border-danger bg-surface'
                : 'border-border-strong bg-surface hover:bg-layer-hover',
          )}
        >
          <FileAudio size={20} className="text-fg-secondary" aria-hidden="true" />
          <span className="text-sm text-fg">
            <span className="font-medium text-accent-text">Choose a recording</span> or drag it here
          </span>
          <span className="type-caption text-fg-secondary">
            Audio or video: .mp3, .m4a, .wav, .mp4, .webm or .mov, up to 1 GB
          </span>
          <input
            ref={inputRef}
            id="source-recording"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-describedby={shownError ? 'source-recording-error' : undefined}
            onChange={(e) => choose(e.target.files?.[0])}
          />
        </label>
      ) : (
        <div className="flex items-center gap-3 rounded-control border border-border bg-surface-raised px-3 py-2">
          <FileAudio size={16} className="shrink-0 text-fg-secondary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm text-fg">{file.name}</span>
          <span className="type-caption text-fg-secondary">{formatBytes(file.size)}</span>
          {!running && (
            <button
              type="button"
              aria-label={`Remove ${file.name}`}
              onClick={() => {
                onFile(null);
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="inline-flex size-6 items-center justify-center rounded-xs text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {!file && <RecorderPanel onRecorded={choose} />}

      <p className="flex items-start gap-2 type-caption text-fg-secondary">
        <ShieldCheck size={14} className="mt-px shrink-0 text-success-text" aria-hidden="true" />
        Transcribed for free in this browser. The recording is never uploaded; only the transcript
        is saved. English only, and you add speaker names afterwards.
      </p>

      {allowance && (
        <p
          className="flex items-start gap-2 type-caption text-fg-secondary"
          data-testid="transcription-allowance"
        >
          <Clock size={14} className="mt-px shrink-0" aria-hidden="true" />
          {allowanceSummary(allowance)}
        </p>
      )}

      {file && state.status === 'idle' && (
        <div>
          <Button type="button" variant="secondary" onClick={onStart}>
            Transcribe on this device
          </Button>
        </div>
      )}

      {state.status !== 'idle' && (
        <section
          aria-label="Transcription progress"
          aria-live="polite"
          aria-busy={running}
          className={cn(
            'flex flex-col gap-2.5 rounded-card border bg-surface-raised p-3',
            state.status === 'failed' ? 'border-danger-text' : 'border-accent-border',
          )}
        >
          <ol className="flex flex-col gap-2.5">
            {state.steps.map((s, i) => (
              <li key={s.id} className="flex gap-2.5">
                <span
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
                    s.state === 'done' && 'border-transparent bg-success-subtle text-success-text',
                    s.state === 'running' && 'border-accent-border text-accent-text',
                    s.state === 'failed' && 'border-transparent bg-danger-subtle text-danger-text',
                    s.state === 'pending' && 'border-border text-fg-muted',
                  )}
                  aria-hidden="true"
                >
                  {s.state === 'done' ? (
                    <Check size={12} />
                  ) : s.state === 'running' ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : s.state === 'failed' ? (
                    <X size={12} />
                  ) : (
                    <Circle size={8} />
                  )}
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span
                    className={cn(
                      'type-body-sm',
                      s.state === 'pending' ? 'text-fg-muted' : 'text-fg',
                    )}
                  >
                    <span className="sr-only">
                      Step {i + 1}, {s.state === 'running' ? 'in progress' : s.state}:{' '}
                    </span>
                    {s.label}
                  </span>
                  {s.detail && <span className="type-caption text-fg-secondary">{s.detail}</span>}
                </div>
              </li>
            ))}
          </ol>
          {state.error && <p className="type-body-sm text-danger-text">{state.error}</p>}
          {state.status === 'failed' && state.canRetry && file && (
            <div>
              <Button type="button" variant="secondary" size="sm" onClick={onStart}>
                Try again
              </Button>
            </div>
          )}
        </section>
      )}

      {shownError && (
        <p id="source-recording-error" className="type-caption text-danger-text">
          {shownError}
        </p>
      )}
    </div>
  );
}

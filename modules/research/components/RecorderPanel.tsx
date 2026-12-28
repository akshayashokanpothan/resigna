'use client';

import { useState } from 'react';
import { Mic, Pause, Play, Square, X } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { Notification } from '@/shared/components/Notification';
import { formatClock } from '../recording/recorder';
import { useRecorder } from '../recording/use-recorder';

/**
 * Record a session in this browser. Recording only starts once the researcher
 * confirms the participant agreed; the audio never leaves this device. The
 * finished recording goes to the transcriber like an uploaded file.
 */
export function RecorderPanel({
  onRecorded,
  disabled = false,
}: {
  onRecorded: (file: File) => void;
  disabled?: boolean;
}) {
  const recorder = useRecorder();
  const [consent, setConsent] = useState(false);
  const [withCall, setWithCall] = useState(false);
  const live = recorder.status === 'recording' || recorder.status === 'paused';

  if (!recorder.supported) return null;

  const finish = async () => {
    const file = await recorder.stop();
    if (file) onRecorded(file);
  };

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <Mic size={16} className="text-fg-secondary" aria-hidden="true" />
        <p className="text-sm font-medium text-fg">Or record now</p>
      </div>

      {live ? (
        <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
          <span
            className={
              recorder.status === 'recording'
                ? 'inline-flex items-center gap-2 text-sm text-danger-text'
                : 'inline-flex items-center gap-2 text-sm text-fg-secondary'
            }
          >
            <span
              aria-hidden="true"
              className={
                recorder.status === 'recording'
                  ? 'size-2 rounded-full bg-danger'
                  : 'size-2 rounded-full bg-fg-muted'
              }
            />
            {recorder.status === 'recording' ? 'Recording' : 'Paused'}
          </span>
          <span className="font-mono text-sm tabular-nums text-fg">
            {formatClock(recorder.seconds)}
          </span>
          <div className="ml-auto flex gap-2">
            {recorder.status === 'recording' ? (
              <Button size="sm" variant="secondary" leadingIcon={Pause} onClick={recorder.pause}>
                Pause
              </Button>
            ) : (
              <Button size="sm" variant="secondary" leadingIcon={Play} onClick={recorder.resume}>
                Resume
              </Button>
            )}
            <Button size="sm" leadingIcon={Square} onClick={() => void finish()}>
              Stop and use
            </Button>
            <Button size="sm" variant="ghost" leadingIcon={X} onClick={recorder.discard}>
              Discard
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Checkbox
            id="record-consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            label="The participant has agreed to be recorded"
            description="You must have their permission before you record."
          />
          {recorder.tabAudioSupported && (
            <Checkbox
              id="record-call"
              checked={withCall}
              onChange={(e) => setWithCall(e.target.checked)}
              label="Also record the call"
              description="For a Google Meet call: pick the Meet tab and tick “Also share tab audio”, so the participant’s voice is included."
            />
          )}
          {recorder.error && (
            <Notification tone="warning" title="Could not record">
              {recorder.error}
            </Notification>
          )}
          <div>
            <Button
              size="sm"
              leadingIcon={Mic}
              disabled={!consent || disabled || recorder.status === 'starting'}
              isLoading={recorder.status === 'starting'}
              onClick={() => void recorder.start({ includeTabAudio: withCall })}
            >
              Start recording
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import { FileSearch, RotateCw } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Notification } from '@/shared/components/Notification';
import { SignalTrace } from '@/shared/components/SignalTrace';
import type { SourceStatus } from '../types/research.types';

interface ExtractionStatusProps {
  status: SourceStatus;
  errorMessage: string | null;
  /** A PDF or Word file whose text hasn't been read yet. */
  isDocument: boolean;
  readOnly: boolean;
  isPending: boolean;
  onExtract: () => void;
}

/** What happens to a source between upload and ready: reading, failed, or waiting to start. */
export function ExtractionStatus({
  status,
  errorMessage,
  isDocument,
  readOnly,
  isPending,
  onExtract,
}: ExtractionStatusProps) {
  if (status === 'failed') {
    return (
      <Notification tone="danger" title="Couldn’t read this source">
        <p>{errorMessage ?? 'Something went wrong while reading the text.'}</p>
        {!readOnly && (
          <Button
            className="mt-3"
            variant="secondary"
            size="sm"
            leadingIcon={RotateCw}
            onClick={onExtract}
            isLoading={isPending}
            loadingText="Reading…"
          >
            Try again
          </Button>
        )}
      </Notification>
    );
  }
  if (status === 'extracting' || status === 'normalizing' || isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 type-body-sm text-fg-secondary"
      >
        <SignalTrace size="inherit" decorative className="size-5 shrink-0 text-accent-text" />
        {status === 'normalizing' ? 'Finding speakers and sections…' : 'Reading the text…'}
      </div>
    );
  }
  return (
    <Notification tone="info" title={isDocument ? 'Text not read yet' : 'Preparing the text'}>
      <p>
        Resigna reads the text, splits it into speaker turns, sections or rows, and keeps exact
        positions so every piece of evidence points back to the original words.
      </p>
      {!readOnly && (
        <Button className="mt-3" size="sm" leadingIcon={FileSearch} onClick={onExtract}>
          Read text now
        </Button>
      )}
    </Notification>
  );
}

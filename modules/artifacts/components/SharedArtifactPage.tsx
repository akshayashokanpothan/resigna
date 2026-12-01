'use client';

import { Logo } from '@/shared/components/Logo';
import { Badge } from '@/shared/components/Badge';
import { formatRelativeDate } from '@/shared/utils/format';
import { ARTIFACT_TYPE_LABELS } from '../domain/artifact.domain';
import type { SharedArtifact } from '../types/artifacts.types';
import { ArtifactView } from './ArtifactView';

/**
 * A share link's page (6d): the artifact read-only, for people without an
 * account. Nothing links into the project; participants show by code only.
 */
export function SharedArtifactPage({ shared }: { shared: SharedArtifact }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <Logo height={20} />
        <span className="type-caption text-fg-secondary">Shared read-only from Resigna</span>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{ARTIFACT_TYPE_LABELS[shared.type] ?? 'Artifact'}</Badge>
            <span className="type-caption text-fg-secondary">
              Version {shared.version} · updated {formatRelativeDate(shared.updatedAt)}
            </span>
          </div>
          <h1 className="type-heading-lg text-fg">{shared.doc.name}</h1>
        </div>
        <ArtifactView projectId={null} doc={shared.doc} showName={false} />
        <p className="type-caption text-fg-secondary">
          Every line rests on research evidence. Quotes appear only where the participant agreed,
          and people are shown by code.
        </p>
      </main>
    </div>
  );
}

/** What a link shows when it was turned off, expired, or never existed. */
export function SharedArtifactGone() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-5 text-center">
      <Logo height={20} />
      <h1 className="type-heading-md text-fg">This link isn’t available</h1>
      <p className="max-w-md type-body-sm text-fg-secondary">
        It may have been turned off or expired. Ask the person who shared it for a new link.
      </p>
    </div>
  );
}

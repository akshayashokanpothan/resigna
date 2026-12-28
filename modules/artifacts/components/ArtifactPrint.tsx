'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from '@/shared/icons';
import { Button, buttonVariants } from '@/shared/components/Button';
import { NetworkError, NotFound } from '@/shared/components/ErrorPage';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { ARTIFACT_TYPE_LABELS } from '../domain/artifact.domain';
import { useArtifact, useArtifactVersion } from '../hooks/use-artifacts';
import { ArtifactView } from './ArtifactView';

/**
 * The print layout of an artifact (6d, decision P6-6): light colours, no app
 * around it. It opens the browser's print dialog once the artifact has loaded,
 * where "Save as PDF" makes the PDF.
 */
export function ArtifactPrint({
  projectId,
  artifactId,
}: {
  projectId: string;
  artifactId: string;
}) {
  const artifact = useArtifact(projectId, artifactId);
  const version = useArtifactVersion(projectId, artifact.data?.currentVersionId);
  const doc = version.data?.doc;
  const printed = useRef(false);

  useEffect(() => {
    if (!doc || printed.current) return;
    printed.current = true;
    document.title = doc.name;
    // Let fonts and layout settle first.
    const t = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(t);
  }, [doc]);

  if (artifact.isError || version.isError)
    return <NetworkError onRetry={() => void artifact.refetch()} />;
  if (!artifact.isLoading && !artifact.data) return <NotFound resource="Artifact" />;

  const current = artifact.data?.versions.find((v) => v.id === artifact.data?.currentVersionId);
  return (
    <div className="paper min-h-screen">
      <div className="flex items-center justify-between gap-2 border-b border-border px-6 py-3 print:hidden">
        <Link
          href={ROUTES.artifact(projectId, artifactId)}
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </Link>
        <Button size="sm" leadingIcon={Printer} disabled={!doc} onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-6 print:max-w-none print:p-0">
        {!doc || !artifact.data ? (
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-96 w-full rounded-card" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <p className="type-caption text-fg-secondary">
                {ARTIFACT_TYPE_LABELS[artifact.data.type]}
                {current ? ` · Version ${current.version}` : ''} · Resigna
              </p>
              <h1 className="type-heading-lg text-fg">{doc.name}</h1>
            </div>
            <ArtifactView projectId={projectId} doc={doc} showName={false} />
          </>
        )}
      </main>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { ArrowRight, Compass } from '@/shared/icons';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import type { FirstRunStep } from '../domain/first-run.domain';

const chip =
  'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent-subtle px-3 text-xs text-accent-text transition-colors hover:bg-layer-hover focus-ring';

/** "Next step: …", a small chip that says what to do next and goes there. */
export function NextStepChip({ step }: { step: FirstRunStep }) {
  const openCreate = useProjectDialogStore((s) => s.openCreate);
  const body = (
    <>
      <Compass size={13} aria-hidden="true" className="shrink-0" />
      <span className="truncate">
        <span className="font-medium">Next step:</span> {step.title}
      </span>
      <ArrowRight size={12} aria-hidden="true" className="shrink-0" />
    </>
  );
  return step.href ? (
    <Link href={step.href} className={chip}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={openCreate} className={chip}>
      {body}
    </button>
  );
}

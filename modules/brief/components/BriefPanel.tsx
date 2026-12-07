'use client';

import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Skeleton } from '@/shared/components/Skeleton';
import { useWorkspaceAccess } from '@/modules/workspace';
import { isBriefEmpty, missingSteps } from '../domain/brief.domain';
import { useBrief, useSaveBrief } from '../hooks/use-brief';
import { briefToDraft } from '../repositories/supabase-brief.repository';
import type { BriefDraft } from '../types/brief.types';
import { BriefSkipNotice } from './BriefSkipNotice';
import { BriefSummary } from './BriefSummary';
import { BriefWizard } from './BriefWizard';

/** The project brief on the Overview: what the project is for, plus the nudge while it is thin. */
export function BriefPanel({
  projectId,
  readOnly = false,
}: {
  projectId: string;
  readOnly?: boolean;
}) {
  const brief = useBrief(projectId);
  const save = useSaveBrief();
  const { canEdit } = useWorkspaceAccess();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BriefDraft>(() => briefToDraft(null));
  const mayEdit = canEdit && !readOnly;

  if (brief.isLoading) return <Skeleton className="h-24 w-full" />;
  const current = briefToDraft(brief.data);
  const empty = isBriefEmpty(current);
  const thin = missingSteps(current).length > 0;

  const open = () => {
    setDraft(current);
    setEditing(true);
  };

  return (
    <section
      aria-labelledby="brief-heading"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList size={16} aria-hidden="true" className="text-fg-secondary" />
          <h2 id="brief-heading" className="type-heading-sm text-fg">
            Project brief
          </h2>
        </div>
        {mayEdit && (
          <Button variant="secondary" size="sm" onClick={open}>
            {empty ? 'Set up brief' : 'Edit brief'}
          </Button>
        )}
      </div>

      {empty ? (
        <p className="text-sm text-fg-secondary">
          Tell Resigna what you want to understand and what you will decide with it.
        </p>
      ) : (
        <BriefSummary draft={current} />
      )}
      {thin && <BriefSkipNotice />}

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Project brief"
        description="Change anything, skip anything. Your agent uses this as context."
        size="lg"
      >
        <BriefWizard
          draft={draft}
          onChange={setDraft}
          onFinish={async () => {
            try {
              await save.mutateAsync({ projectId, draft });
              setEditing(false);
            } catch {
              /* the hook already shows an error toast */
            }
          }}
          finishLabel="Save brief"
          pendingLabel="Saving…"
          isPending={save.isPending}
          onExit={() => setEditing(false)}
          exitLabel="Cancel"
        />
      </Dialog>
    </section>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/shared/components/Dialog';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import { useWorkspaceAccess } from '@/modules/workspace';
import {
  BriefWizard,
  emptyBrief,
  isBriefEmpty,
  useSaveBrief,
  type BriefDraft,
} from '@/modules/brief';
import { useCreateProjectFlow } from '../hooks/use-project-actions';
import type { ProjectFormValues } from '../schemas/project.schema';
import { ProjectForm } from './ProjectForm';

interface CreateProjectDialogProps {
  workspaceId: string | undefined;
}

export function CreateProjectDialog({ workspaceId }: CreateProjectDialogProps) {
  const { isCreateOpen, closeCreate } = useProjectDialogStore();
  // The database refuses viewers too (migration 0029); this keeps the dialog from opening at all.
  const { role } = useWorkspaceAccess();
  const { submit, isPending } = useCreateProjectFlow(workspaceId);
  const saveBrief = useSaveBrief();

  // Stage 1 is the name; stage 2 is the guided brief. Both are kept until the dialog closes.
  const [values, setValues] = useState<ProjectFormValues | null>(null);
  const [brief, setBrief] = useState<BriefDraft>(emptyBrief);

  // Don't leave the dialog open for the next visit if the user navigates away.
  useEffect(() => closeCreate, [closeCreate]);

  const close = () => {
    setValues(null);
    setBrief(emptyBrief());
    closeCreate();
  };

  const inBrief = values !== null;

  const finishWithBrief = async () => {
    if (!values) return;
    const created = await submit(values, async (projectId) => {
      if (!isBriefEmpty(brief)) {
        await saveBrief.mutateAsync({ projectId, draft: brief, quiet: true });
      }
    });
    if (created) close();
  };

  return (
    <Dialog
      open={isCreateOpen && role !== 'viewer'}
      onClose={close}
      title={inBrief ? `Brief for ${values.name}` : 'New project'}
      description={
        inBrief
          ? 'A few questions, the way a researcher would start. Skip any you like.'
          : 'A project holds the research, evidence and deliverables for one study.'
      }
      size={inBrief ? 'lg' : 'md'}
    >
      {inBrief ? (
        <BriefWizard
          draft={brief}
          onChange={setBrief}
          onFinish={finishWithBrief}
          finishLabel="Create project"
          pendingLabel="Creating…"
          isPending={isPending || saveBrief.isPending}
          onExit={() => setValues(null)}
          exitLabel="Back to name"
        />
      ) : (
        <ProjectForm
          defaultValues={values ?? undefined}
          submitLabel="Create without brief"
          pendingLabel="Creating…"
          isPending={isPending}
          onCancel={close}
          onContinue={(v) => setValues(v)}
          continueLabel="Set up brief"
          onSubmit={async (v) => {
            const created = await submit(v);
            if (created) close();
            return created;
          }}
        />
      )}
    </Dialog>
  );
}

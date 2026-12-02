'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useProjects } from '@/modules/projects';
import { useStudies } from '@/modules/research';
import { useFirstWorkspace } from '@/modules/workspace';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { toast } from '@/shared/utils/toast';
import type { MeetingConnection } from '../meetings/client';
import { useMeetingConnectionActions } from '../meetings/use-meetings';

/**
 * Meeting account helpers for Settings → Integrations (7d): the sign-in result
 * toast and the daily import settings.
 */

/** What the person sees after coming back from Google, Zoom or Microsoft. */
const RESULT_MESSAGES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  connected_google: { tone: 'success', text: 'Google Meet connected' },
  connected_zoom: { tone: 'success', text: 'Zoom connected' },
  connected_microsoft: { tone: 'success', text: 'Microsoft Teams connected' },
  connected_miro: { tone: 'success', text: 'Miro connected' },
  declined: { tone: 'error', text: 'Access wasn’t allowed, so nothing was connected.' },
  failed: { tone: 'error', text: 'Could not connect the account. Please try again.' },
  not_configured: {
    tone: 'error',
    text: 'This meeting app isn’t set up on Resigna yet. Ask your admin to add its app keys.',
  },
};

/** Shows the result of a sign-in once, then takes it out of the address. */
export function useMeetingResultToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const result = params.get('meetings');
  useEffect(() => {
    if (!result) return;
    const message = RESULT_MESSAGES[result];
    if (message?.tone === 'success') toast.success(message.text);
    else if (message) toast.error(message.text);
    const next = new URLSearchParams(params.toString());
    next.delete('meetings');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [result, params, router, pathname]);
}

export function AutoImportDialog({
  connection,
  dailyCheck,
  onClose,
}: {
  connection: MeetingConnection | null;
  dailyCheck: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!connection}
      onClose={onClose}
      size="md"
      title="Daily import"
      description="Once a day, Resigna brings new meetings with a finished transcript into the project you choose. Meetings already imported are skipped."
    >
      {connection && (
        <AutoImportForm
          key={connection.id}
          connection={connection}
          dailyCheck={dailyCheck}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function AutoImportForm({
  connection,
  dailyCheck,
  onClose,
}: {
  connection: MeetingConnection;
  dailyCheck: boolean;
  onClose: () => void;
}) {
  const { workspace } = useFirstWorkspace();
  const projects = useProjects(workspace?.id);
  const actions = useMeetingConnectionActions();
  const [projectId, setProjectId] = useState(connection.autoProjectId ?? '');
  const [studyId, setStudyId] = useState(connection.autoStudyId ?? '');
  const [filter, setFilter] = useState(connection.autoTitleFilter ?? '');

  const save = (on: boolean) =>
    actions.saveAutoImport.mutate(
      {
        id: connection.id,
        settings: on
          ? {
              autoProjectId: projectId || null,
              autoStudyId: studyId || null,
              autoTitleFilter: filter,
            }
          : { autoProjectId: null, autoStudyId: null, autoTitleFilter: null },
      },
      { onSuccess: onClose },
    );

  const active = (projects.data ?? []).filter((p) => p.status === 'active');

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      {!dailyCheck && (
        <Notification tone="warning" title="The daily check isn’t switched on yet">
          Your choice is saved now and starts working once the server’s daily check is set up. Until
          then, import meetings from Add source → From a meeting.
        </Notification>
      )}
      <Field label="Project" required>
        <Select
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value);
            setStudyId('');
          }}
        >
          <option value="">Choose a project</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      {projectId && <StudyField projectId={projectId} value={studyId} onChange={setStudyId} />}
      <Field
        label="Only meetings whose title contains"
        helperText="Optional, for example “Interview”. Leave empty to import every meeting with a transcript."
      >
        <Input value={filter} maxLength={200} onChange={(e) => setFilter(e.target.value)} />
      </Field>
      <div className="flex justify-between gap-2">
        {connection.autoProjectId ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => save(false)}
            disabled={actions.saveAutoImport.isPending}
          >
            Turn off
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!projectId}
            isLoading={actions.saveAutoImport.isPending}
            loadingText="Saving…"
          >
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}

function StudyField({
  projectId,
  value,
  onChange,
}: {
  projectId: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const studies = useStudies(projectId);
  return (
    <Field label="Study" helperText="Leave on the first study, or choose one.">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">The project’s first study</option>
        {(studies.data ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </Select>
    </Field>
  );
}

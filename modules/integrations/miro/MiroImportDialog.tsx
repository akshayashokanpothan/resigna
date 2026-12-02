'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { RetryButton } from '@/shared/components/RetryButton';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { toast } from '@/shared/utils/toast';
import { useStudies } from '@/modules/research/hooks/use-research';
import { MiroLogo } from '../components/integration-logos';
import { connectUrl, MeetingRequestError } from '../meetings/client';
import { useMeetingConnections } from '../meetings/use-meetings';
import { summarizeMiroImport } from './miro';
import { useImportMiroBoard, useMiroBoards } from './use-miro';

/**
 * Themes → Import from Miro: pick a board; its named frames come in as
 * suggested themes and its stickies as suggested observations, waiting under
 * "From a board" to be accepted or dismissed. Importing again adds only what
 * is new.
 */
export function MiroImportDialog({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title="Import from Miro"
      description="Named frames become suggested themes and stickies become suggested observations. Nothing is accepted until you review it, and importing again only adds what’s new."
    >
      {open && <MiroImportForm projectId={projectId} onClose={onClose} />}
    </Dialog>
  );
}

function MiroImportForm({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const pathname = usePathname();
  const connections = useMeetingConnections();
  const accounts = (connections.data ?? []).filter((c) => c.provider === 'miro');
  const [chosen, setChosen] = useState<string | null>(null);
  const account = accounts.find((c) => c.id === chosen) ?? accounts[0] ?? null;
  const boards = useMiroBoards(account?.status === 'active' ? account.id : null);
  const studies = useStudies(projectId);
  const [boardId, setBoardId] = useState('');
  const [studyId, setStudyId] = useState('');
  const importer = useImportMiroBoard(projectId);

  if (connections.isLoading) {
    return (
      <div className="flex flex-col gap-2" role="status">
        <span className="sr-only">Loading your Miro accounts</span>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (!account) {
    return (
      <div className="flex flex-col items-start gap-4">
        <div className="flex items-center gap-3">
          <MiroLogo className="size-10" />
          <p className="type-body-sm text-fg-secondary">
            Connect your Miro account first. Resigna only reads the boards you choose to import.
          </p>
        </div>
        <div className="flex w-full justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Link
            href={ROUTES.settingsSection('integrations')}
            className={buttonVariants({ variant: 'primary', size: 'md' })}
          >
            Connect Miro in Settings
          </Link>
        </div>
      </div>
    );
  }

  const reconnect =
    account.status === 'needs_reconnect' ||
    (boards.error instanceof MeetingRequestError && boards.error.code === 'reconnect');
  const list = boards.data ?? [];
  const board = list.find((b) => b.id === boardId) ?? list[0] ?? null;

  const submit = () => {
    if (!board) return;
    importer.mutate(
      { connectionId: account.id, studyId: studyId || null, boardId: board.id },
      {
        onSuccess: (result) => {
          toast.success(summarizeMiroImport(result));
          onClose();
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {accounts.length > 1 && (
        <Field label="Miro account">
          <Select
            value={account.id}
            onChange={(e) => {
              setChosen(e.target.value);
              setBoardId('');
            }}
          >
            {accounts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.accountName ?? c.accountEmail ?? 'Miro'}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {reconnect ? (
        <Notification tone="warning" title="Sign in to Miro again">
          <span className="flex flex-col items-start gap-2">
            <span>{account.lastError ?? 'The sign-in has expired or was removed.'}</span>
            <a
              href={connectUrl('miro', pathname)}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Reconnect
            </a>
          </span>
        </Notification>
      ) : boards.isLoading ? (
        <div className="flex flex-col gap-2" role="status">
          <span className="sr-only">Loading your boards</span>
          <Skeleton className="h-10 w-full" />
        </div>
      ) : boards.isError ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-border p-4">
          <p className="type-body-sm text-fg-secondary">{boards.error.message}</p>
          <RetryButton onClick={() => void boards.refetch()} />
        </div>
      ) : list.length === 0 ? (
        <p className="type-body-sm text-fg-secondary">
          This Miro account has no boards yet, or none it can open.
        </p>
      ) : (
        <Field label="Board">
          <Select value={board?.id ?? ''} onChange={(e) => setBoardId(e.target.value)}>
            {list.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label="Study" helperText="Themes and observations from the board go in this study.">
        <Select value={studyId} onChange={(e) => setStudyId(e.target.value)}>
          <option value="">No particular study</option>
          {(studies.data ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={importer.isPending}>
          Cancel
        </Button>
        <Button
          onClick={submit}
          disabled={!board || reconnect}
          isLoading={importer.isPending}
          loadingText="Importing…"
        >
          Import board
        </Button>
      </div>
    </div>
  );
}

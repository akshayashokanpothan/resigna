'use client';

import { useMemo, useState } from 'react';
import { useCurrentUser } from '@/modules/auth';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Textarea } from '@/shared/components/Input';
import { parseCsv } from '../domain/panel';
import { useImportPeople } from '../hooks/use-panel';

interface ImportDialogProps {
  projectId: string;
  open: boolean;
  onClose: () => void;
  existingEmails: string[];
}

export function ImportDialog({ projectId, open, onClose, existingEmails }: ImportDialogProps) {
  const { user } = useCurrentUser();
  const run = useImportPeople(projectId);
  const [text, setText] = useState('');
  const result = useMemo(() => parseCsv(text, existingEmails), [text, existingEmails]);

  async function readFile(file: File | undefined) {
    if (file) setText(await file.text());
  }

  async function submit() {
    if (!user || result.people.length === 0) return;
    try {
      await run.mutateAsync({ userId: user.id, people: result.people });
      setText('');
      onClose();
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Import people"
      description="Paste rows or choose a CSV file with the columns name, email, segment. Repeated emails are skipped."
    >
      <div className="flex flex-col gap-4">
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Choose a CSV file"
          className="type-caption text-fg-secondary"
          onChange={(e) => void readFile(e.target.files?.[0])}
        />
        <Field id="panel-import" label="Rows">
          <Textarea
            rows={7}
            placeholder={'name,email,segment\nMeera S.,meera@example.com,D2C shopper'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        {text.trim() !== '' && (
          <div className="type-caption text-fg-secondary" role="status">
            {result.people.length} ready to add
            {result.skipped.length > 0 && `, ${result.skipped.length} skipped`}.
            {result.skipped.slice(0, 3).map((s) => (
              <div key={s.line}>
                Line {s.line}: {s.reason}
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            isLoading={run.isPending}
            disabled={result.people.length === 0}
          >
            Add {result.people.length || ''} {result.people.length === 1 ? 'person' : 'people'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

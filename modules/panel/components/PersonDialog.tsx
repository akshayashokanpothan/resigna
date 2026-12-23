'use client';

import { useState } from 'react';
import { useCurrentUser } from '@/modules/auth';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { CONTACT_META, checkPerson } from '../domain/panel';
import { useSavePerson } from '../hooks/use-panel';
import { CONTACT_STATUSES, type ContactStatus, type PanelPerson } from '../types/panel.types';

interface PersonDialogProps {
  projectId: string;
  open: boolean;
  onClose: () => void;
  person?: PanelPerson;
}

export function PersonDialog({ projectId, open, onClose, person }: PersonDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={person ? `Edit ${person.name}` : 'Add person to the panel'}
      description="Contact details are visible only to people who can edit this project. AI and exports never use them."
    >
      <PersonForm
        key={person?.id ?? 'new'}
        projectId={projectId}
        onClose={onClose}
        person={person}
      />
    </Dialog>
  );
}

function PersonForm({
  projectId,
  onClose,
  person,
}: {
  projectId: string;
  onClose: () => void;
  person?: PanelPerson;
}) {
  const { user } = useCurrentUser();
  const save = useSavePerson(projectId);
  const [name, setName] = useState(person?.name ?? '');
  const [email, setEmail] = useState(person?.email ?? '');
  const [segment, setSegment] = useState(person?.segment ?? '');
  const [notes, setNotes] = useState(person?.notes ?? '');
  const [status, setStatus] = useState<ContactStatus>(person?.contactStatus ?? 'available');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    const checked = checkPerson({ name, email, segment, notes, contactStatus: status });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    try {
      await save.mutateAsync({ id: person?.id, userId: user.id, input: checked.value });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="panel-name" label="Name">
        <Input autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="panel-email" label="Email" error={error ?? undefined}>
        <Input
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field id="panel-segment" label="Segment" optional helperText="For example, Store owner.">
        <Input autoComplete="off" value={segment} onChange={(e) => setSegment(e.target.value)} />
      </Field>
      <Field id="panel-status" label="Contact">
        <Select value={status} onChange={(e) => setStatus(e.target.value as ContactStatus)}>
          {CONTACT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {CONTACT_META[s].label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="panel-notes" label="Notes" optional>
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" isLoading={save.isPending}>
          {person ? 'Save' : 'Add person'}
        </Button>
      </div>
    </form>
  );
}

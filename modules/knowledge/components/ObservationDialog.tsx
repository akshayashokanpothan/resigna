'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Select, Textarea } from '@/shared/components/Input';
import { OBSERVATION_KIND_LABELS } from '../domain/knowledge.domain';
import type { Observation, ObservationInput, ObservationKind } from '../types/knowledge.types';

const KINDS = Object.keys(OBSERVATION_KIND_LABELS) as ObservationKind[];

interface ObservationDialogProps {
  open: boolean;
  onClose: () => void;
  /** The evidence the observation will rest on, shown as a quote. */
  quote?: string | null;
  observation?: Observation;
  isPending: boolean;
  onSave: (input: ObservationInput) => Promise<void>;
}

/** Write an observation: something noticed in the data, in your own words (not yet an insight). */
export function ObservationDialog(props: ObservationDialogProps) {
  const { open, onClose, observation } = props;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={observation ? 'Edit observation' : 'Add observation'}
      description="Something you noticed in the data, in your own words. It stays linked to its evidence."
    >
      {open && <ObservationForm key={observation?.id ?? 'new'} {...props} />}
    </Dialog>
  );
}

function ObservationForm({
  onClose,
  quote,
  observation,
  isPending,
  onSave,
}: ObservationDialogProps) {
  const [content, setContent] = useState(observation?.content ?? '');
  const [kind, setKind] = useState<ObservationKind | ''>(observation?.kind ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = content.trim();
    if (!text) return setError('Write what you noticed');
    if (text.length > 2000) return setError('Keep it to 2,000 characters or fewer');
    try {
      await onSave({ content: text, kind: kind || null });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {quote && (
        <blockquote className="max-h-32 overflow-y-auto border-l-2 border-accent pl-3 type-body-sm text-fg-secondary">
          “{quote}”
        </blockquote>
      )}
      <Field id="observation-content" label="Observation" error={error ?? undefined}>
        <Textarea
          rows={3}
          autoFocus
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Patients aren't sure a booking went through, so they call to check"
        />
      </Field>
      <Field id="observation-kind" label="Kind" optional>
        <Select value={kind} onChange={(e) => setKind(e.target.value as ObservationKind | '')}>
          <option value="">Not set</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {OBSERVATION_KIND_LABELS[k]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isPending} loadingText="Saving…">
          {observation ? 'Save changes' : 'Add observation'}
        </Button>
      </div>
    </form>
  );
}

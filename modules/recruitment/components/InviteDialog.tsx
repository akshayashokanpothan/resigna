'use client';

import { useState } from 'react';
import { useCurrentUser } from '@/modules/auth';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Textarea } from '@/shared/components/Input';
import { useInviteApplicant } from '../hooks/use-recruitment';
import type { Applicant } from '../types/recruitment.types';

interface InviteDialogProps {
  projectId: string;
  studyId: string;
  applicant: Applicant | null;
  onClose: () => void;
}

export function InviteDialog({ projectId, studyId, applicant, onClose }: InviteDialogProps) {
  return (
    <Dialog
      open={applicant !== null}
      onClose={onClose}
      size="md"
      title={applicant ? `Invite ${applicant.name}` : 'Invite'}
      description="Resigna emails the invitation. Add a personal note and a thank-you if you like."
    >
      {applicant && (
        <InviteForm
          key={applicant.id}
          projectId={projectId}
          studyId={studyId}
          applicant={applicant}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function InviteForm({
  projectId,
  studyId,
  applicant,
  onClose,
}: {
  projectId: string;
  studyId: string;
  applicant: Applicant;
  onClose: () => void;
}) {
  const { user } = useCurrentUser();
  const invite = useInviteApplicant(projectId, studyId);
  const [message, setMessage] = useState('');
  const [incentive, setIncentive] = useState('');

  async function send() {
    try {
      await invite.mutateAsync({ id: applicant.id, message, incentive });
      onClose();
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="type-body-sm text-fg-secondary">
        To {applicant.email}. The email includes the recording and consent wording and asks them to
        reply with times that suit them. Replies go to {user?.email ?? 'your email address'}.
      </p>
      <Field id="invite-message" label="Personal note" optional>
        <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <Field
        id="invite-incentive"
        label="Thank-you"
        optional
        helperText="For example, ₹500 voucher."
      >
        <Input value={incentive} onChange={(e) => setIncentive(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void send()} isLoading={invite.isPending}>
          {applicant.status === 'invited' ? 'Send again' : 'Send invitation'}
        </Button>
      </div>
    </div>
  );
}

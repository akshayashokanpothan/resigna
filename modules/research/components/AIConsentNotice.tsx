import Link from 'next/link';
import { buttonVariants } from '@/shared/components/Button';
import { Notification } from '@/shared/components/Notification';
import { ROUTES } from '@/shared/constants/routes';

interface AIConsentNoticeProps {
  projectId: string;
  studyId: string;
  participantId: string;
  participantLabel: string;
  reason: 'limited' | 'pending';
  readOnly: boolean;
}

/**
 * Tells the researcher up front why AI will find little or nothing in this source, and where to
 * change that, instead of letting a run end with "nothing new".
 */
export function AIConsentNotice({
  projectId,
  studyId,
  participantId,
  participantLabel,
  reason,
  readOnly,
}: AIConsentNoticeProps) {
  return (
    <Notification
      tone="info"
      title={`AI can’t read what ${participantLabel} said in this source`}
      className="m-4 mb-0"
      action={
        readOnly ? undefined : (
          <div className="flex flex-wrap gap-2">
            <Link
              href={ROUTES.participant(projectId, participantId)}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Change consent
            </Link>
            <Link
              href={ROUTES.study(projectId, studyId)}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Study AI settings
            </Link>
          </div>
        )
      }
    >
      {participantLabel}’s consent is {reason === 'limited' ? 'limited' : 'not recorded yet'}, so
      Resigna keeps their answers away from AI. It can only read the interviewer’s parts, which
      aren’t participant quotes, so Find evidence will come back empty. To include them, change
      their consent, or let this study use limited-consent evidence. You can still select text and
      save evidence yourself.
    </Notification>
  );
}

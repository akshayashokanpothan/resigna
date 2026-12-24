import 'server-only';
import { renderEmail } from '@/modules/email/server/layout.server';
import type { RenderedEmail } from '@/modules/email/server/templates.server';

export interface InviteEmailInput {
  name: string;
  studyTitle: string;
  /** Extra words from the researcher, placed after the introduction. */
  message: string;
  /** For example "₹500 voucher". Empty means no incentive line. */
  incentive: string;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

/** The invitation an applicant gets. Replies go to the researcher, not to Resigna. */
export function inviteEmail(input: InviteEmailInput): RenderedEmail {
  const hi = firstName(input.name);
  const paragraphs = [
    `${hi ? `Hi ${hi}, thank` : 'Thank'} you for applying to take part in our research on “${input.studyTitle}”. We would like to invite you to a conversation of about 45 minutes.`,
  ];
  if (input.message.trim()) paragraphs.push(input.message.trim());
  if (input.incentive.trim()) paragraphs.push(`As a thank you: ${input.incentive.trim()}.`);
  paragraphs.push(
    'With your permission the session may be recorded and transcribed so the team can learn from it. Taking part is voluntary: you can skip any question, ask us to stop recording, or leave at any time.',
    'Reply to this email with a few times that suit you, and we will send a calendar invite with a video link.',
  );
  return {
    subject: `Invitation to take part in research: ${input.studyTitle}`,
    html: renderEmail({
      preview: 'You have been invited to a research conversation.',
      heading: 'You are invited to take part',
      paragraphs,
      note: 'Not interested? Just reply and say so, and we will not contact you again about this study.',
      why: 'You are receiving this because you applied to take part in a research study.',
    }),
  };
}

import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';
import { renderEmail } from './layout.server';

export interface RenderedEmail {
  subject: string;
  html: string;
}

const FREE_LIMITS =
  'On Free you keep up to 3 people and 3 active projects, and the Resigna Basic engine.';

function firstName(name: string | null | undefined): string {
  const n = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return n;
}

export function welcomeEmail(input: {
  name?: string | null;
  appUrl: string;
  trialUrl: string;
}): RenderedEmail {
  const hi = firstName(input.name);
  return {
    subject: `Welcome to ${APP_NAME}`,
    html: renderEmail({
      preview: 'Three steps to your first evidence-backed insight.',
      heading: hi ? `Welcome to ${APP_NAME}, ${hi}` : `Welcome to ${APP_NAME}`,
      paragraphs: [
        `${APP_NAME} turns research into evidence-backed design. Every theme and insight links back to the quote behind it.`,
        'A good way to start: create a project, add a source such as an interview transcript, then ask your research a question.',
        'You can also start a free 7-day Pro trial from Settings, with Motif beside your evidence. No card is needed.',
      ],
      button: { label: 'Open Resigna', url: input.appUrl },
      note: `Start the trial any time at ${input.trialUrl}`,
    }),
  };
}

export function trialStartedEmail(input: { endsOn: string; billingUrl: string }): RenderedEmail {
  return {
    subject: `Your ${APP_NAME} Pro trial has started`,
    html: renderEmail({
      preview: `Pro is on until ${input.endsOn}.`,
      heading: 'Your Pro trial has started',
      paragraphs: [
        `Pro is on for your workspace until ${input.endsOn}. That includes Motif, unlimited people and projects, unlimited transcription, and the FigJam, Miro and meeting integrations.`,
        'No card was taken. If you do nothing, the workspace moves to Free when the trial ends and nothing is deleted.',
      ],
      button: { label: 'See plans', url: input.billingUrl },
    }),
  };
}

export function trialEndingEmail(input: {
  endsOn: string;
  daysLeft: number;
  billingUrl: string;
}): RenderedEmail {
  const when = input.daysLeft <= 1 ? 'tomorrow' : `in ${input.daysLeft} days`;
  return {
    subject: `Your ${APP_NAME} Pro trial ends ${when}`,
    html: renderEmail({
      preview: `Pro ends on ${input.endsOn}.`,
      heading: `Your Pro trial ends ${when}`,
      paragraphs: [
        `Your workspace returns to Free on ${input.endsOn}. ${FREE_LIMITS}`,
        'Projects over the Free limit stay readable, and nothing is deleted. Choose Pro or Atlas to keep Motif and the integrations.',
      ],
      button: { label: 'Choose a plan', url: input.billingUrl },
    }),
  };
}

export function trialEndedEmail(input: { billingUrl: string }): RenderedEmail {
  return {
    subject: `Your ${APP_NAME} Pro trial has ended`,
    html: renderEmail({
      preview: 'Your workspace is on Free. Nothing was deleted.',
      heading: 'Your Pro trial has ended',
      paragraphs: [
        `Your workspace is now on Free. ${FREE_LIMITS}`,
        'All your research is still there. Projects over the Free limit stay readable, but you can only edit three active projects until you upgrade or archive some.',
      ],
      button: { label: 'Choose a plan', url: input.billingUrl },
    }),
  };
}

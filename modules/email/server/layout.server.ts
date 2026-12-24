import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';

/** The logo always loads from the production app host, so it works in every environment. */
export const EMAIL_LOGO_URL = 'https://app.resigna.space/brand/email/resigna-logo.png';
export const EMAIL_HOME_URL = 'https://app.resigna.space';

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export type EmailKind = 'transactional' | 'lifecycle';

export interface EmailContent {
  /** Short line shown in the inbox preview. */
  preview?: string;
  heading: string;
  /** Plain text paragraphs; escaped by the layout. */
  paragraphs: string[];
  /** A 6-digit code or similar, shown in a box. */
  code?: string;
  button?: { label: string; url: string };
  /** Small muted line under the button. */
  note?: string;
  /** transactional (default) = service message, no unsubscribe link. */
  kind?: EmailKind;
  /** Required for lifecycle emails. */
  unsubscribeUrl?: string;
  /** Replaces the "you're receiving this because…" line, for emails to people without an account. */
  why?: string;
}

/** One branded dark layout for every Resigna email. */
export function renderEmail(c: EmailContent): string {
  const kind = c.kind ?? 'transactional';
  const paras = c.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#c3c9d6">${escapeHtml(p)}</p>`,
    )
    .join('\n');
  const code = c.code
    ? `<p style="margin:0 0 20px;padding:14px 0;text-align:center;background:#0b0d12;border:1px solid #262c38;border-radius:12px;font-size:30px;letter-spacing:8px;font-weight:600;color:#f2f4f8;font-family:'SF Mono',Menlo,Consolas,monospace">${escapeHtml(c.code)}</p>`
    : '';
  const button = c.button
    ? `<p style="margin:8px 0 0"><a href="${escapeHtml(c.button.url)}" style="display:inline-block;background:#6e5cf6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">${escapeHtml(c.button.label)}</a></p>`
    : '';
  const note = c.note
    ? `<p style="margin:20px 0 0;font-size:12px;line-height:18px;color:#8b93a7">${escapeHtml(c.note)}</p>`
    : '';
  const why =
    c.why !== undefined
      ? escapeHtml(c.why)
      : kind === 'transactional'
        ? `You’re receiving this because of activity on your ${APP_NAME} account.`
        : `You’re receiving this because you have a ${APP_NAME} account.`;
  const unsub =
    kind === 'lifecycle' && c.unsubscribeUrl
      ? ` <a href="${escapeHtml(c.unsubscribeUrl)}" style="color:#8b93a7">Unsubscribe</a>.`
      : '';
  const preview = c.preview
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(c.preview)}</div>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapeHtml(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#0b0d12;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
${preview}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0d12"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px"><tr><td style="padding:0 4px 20px"><a href="${EMAIL_HOME_URL}" style="text-decoration:none"><img src="${EMAIL_LOGO_URL}" width="140" height="32" alt="${APP_NAME}" style="display:block;border:0"></a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#11151c;border:1px solid #262c38;border-radius:16px"><tr><td style="padding:32px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#f2f4f8;font-weight:600">${escapeHtml(c.heading)}</h1>
${paras}
${code}${button}${note}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px"><tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:#6b7280">${why}${unsub} <a href="${EMAIL_HOME_URL}/privacy" style="color:#8b93a7">Privacy</a> · <a href="${EMAIL_HOME_URL}/terms" style="color:#8b93a7">Terms</a></td></tr></table>
</td></tr></table></body></html>`;
}

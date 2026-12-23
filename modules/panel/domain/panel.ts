import type { ContactStatus, PanelPersonInput } from '../types/panel.types';

/** Free workspaces keep this many people per project (also enforced in the database). */
export const FREE_PANEL_LIMIT = 25;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CONTACT_META: Record<
  ContactStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' }
> = {
  available: { label: 'Contact OK', tone: 'success' },
  invited: { label: 'Invited', tone: 'warning' },
  do_not_contact: { label: 'Do not contact', tone: 'danger' },
};

/** "meera@example.com" becomes "meera@••••.com", so a list does not show full addresses. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 1) return email;
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const tld = dot >= 0 ? domain.slice(dot) : '';
  return `${email.slice(0, at)}@••••${tld}`;
}

export type PersonCheck = { ok: true; value: PanelPersonInput } | { ok: false; error: string };

export function checkPerson(raw: {
  name: string;
  email: string;
  segment?: string;
  notes?: string;
  contactStatus?: ContactStatus;
}): PersonCheck {
  const name = raw.name.trim().slice(0, 200);
  if (!name) return { ok: false, error: 'Enter a name.' };
  const email = raw.email.trim().slice(0, 320);
  if (!EMAIL.test(email)) return { ok: false, error: 'Enter a valid email address.' };
  return {
    ok: true,
    value: {
      name,
      email,
      segment: raw.segment?.trim().slice(0, 200) || null,
      notes: raw.notes?.trim().slice(0, 2000) || null,
      contactStatus: raw.contactStatus ?? 'available',
    },
  };
}

/** Splits one CSV line, honouring double quotes. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export interface ImportResult {
  people: PanelPersonInput[];
  skipped: { line: number; reason: string }[];
}

/**
 * Reads pasted or uploaded CSV with the columns name, email, segment (header row
 * optional; extra columns ignored). Bad rows and repeated emails are skipped, with a reason.
 */
export function parseCsv(text: string, existingEmails: Iterable<string> = []): ImportResult {
  const seen = new Set([...existingEmails].map((e) => e.toLowerCase()));
  const people: PanelPersonInput[] = [];
  const skipped: ImportResult['skipped'] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  lines.forEach((line, index) => {
    const cells = splitLine(line);
    const lower = cells.map((c) => c.toLowerCase());
    if (index === 0 && lower.includes('email') && !cells.some((c) => EMAIL.test(c))) return;
    const [name = '', email = '', segment = ''] = cells;
    const checked = checkPerson({ name, email, segment });
    if (!checked.ok) {
      skipped.push({ line: index + 1, reason: checked.error });
      return;
    }
    const key = checked.value.email.toLowerCase();
    if (seen.has(key)) {
      skipped.push({ line: index + 1, reason: 'Already on the panel.' });
      return;
    }
    seen.add(key);
    people.push(checked.value);
  });
  return { people, skipped };
}

import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { AdminBody, AdminHeader, NoData, Panel } from '@/modules/analytics/admin/parts';
import { Flash, Pills, ago, inputClass } from '@/modules/admin/ui';
import { getIssueReports, type IssueReport } from '@/modules/admin/server/platform-data';
import { replyToIssue, updateIssue } from '../actions';

type Status = '' | IssueReport['status'];
const STATUSES: { id: Status; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'seen', label: 'Seen' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'fixed', label: 'Fixed' },
  { id: 'closed', label: 'Closed' },
];
const NEXT: Exclude<Status, ''>[] = ['seen', 'in_progress', 'fixed', 'closed'];
const PRIORITY_TONE = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  blocking: 'danger',
} as const;

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const status: Status = STATUSES.some((s) => s.id === sp.status) ? (sp.status as Status) : '';
  const reports = await getIssueReports(status);
  const ret = `/admin/support${status ? `?status=${status}` : ''}`;
  return (
    <>
      <AdminHeader title="Support inbox" />
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <Pills
          label="Status"
          items={STATUSES}
          active={status}
          href={(id) => `/admin/support${id ? `?status=${id}` : ''}`}
        />
        {reports.length === 0 ? (
          <Panel title="Reports">
            <NoData>
              No reports here. Reports sent from the app&apos;s Report an issue form land in this
              list.
            </NoData>
          </Panel>
        ) : (
          reports.map((r) => (
            <Panel key={r.id} title={`#${r.ref_number} ${r.title}`} hint={ago(r.created_at)}>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-fg-secondary">
                <Badge tone={r.status === 'new' ? 'accent' : 'neutral'}>
                  {r.status.replace('_', ' ')}
                </Badge>
                <Badge tone={PRIORITY_TONE[r.priority as keyof typeof PRIORITY_TONE] ?? 'neutral'}>
                  {r.priority}
                </Badge>
                <span>{r.category.replace(/_/g, ' ')}</span>
                <span>· {r.release_channel === 'ga' ? 'live' : 'beta'}</span>
                <span>· {r.reporter_email ?? 'unknown person'}</span>
                {r.workspace_id && (
                  <Link
                    href={`/admin/customers/${r.workspace_id}`}
                    className="text-accent-text hover:underline focus-ring"
                  >
                    · {r.workspace_name ?? 'workspace'}
                  </Link>
                )}
              </div>
              <p className="whitespace-pre-wrap text-[13px] text-fg">{r.description}</p>
              {r.page_url && (
                <p className="mt-1 font-mono text-xs text-fg-secondary">{r.page_url}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {NEXT.filter((s) => s !== r.status).map((s) => (
                  <form key={s} action={updateIssue}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value={s} />
                    <input type="hidden" name="return" value={ret} />
                    <Button type="submit" size="sm" variant="ghost">
                      Mark {s.replace('_', ' ')}
                    </Button>
                  </form>
                ))}
              </div>
              {r.reporter_email && (
                <form action={replyToIssue} className="mt-3 flex flex-wrap items-start gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="return" value={ret} />
                  <textarea
                    name="message"
                    required
                    minLength={3}
                    maxLength={3000}
                    rows={2}
                    placeholder={`Reply by email to ${r.reporter_email}`}
                    className={`${inputClass} h-auto min-w-64 flex-1 py-1.5`}
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    Send reply
                  </Button>
                </form>
              )}
            </Panel>
          ))
        )}
      </AdminBody>
    </>
  );
}

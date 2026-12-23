import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import {
  AdminBody,
  AdminHeader,
  Kpi,
  NoData,
  Panel,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import { Flash, inputClass, shortDate } from '@/modules/admin/ui';
import {
  getConsentOverview,
  getDataRequests,
  type DataRequest,
} from '@/modules/admin/server/platform-data';
import { createDataRequest, updateDataRequest } from '../actions';

const KIND = {
  export: 'Export my data',
  delete: 'Delete my data',
  correction: 'Correction',
  other: 'Other',
};
const NEXT: Record<DataRequest['status'], { to: DataRequest['status']; label: string }[]> = {
  received: [{ to: 'in_progress', label: 'Start' }],
  in_progress: [
    { to: 'done', label: 'Mark done' },
    { to: 'rejected', label: 'Refuse' },
  ],
  done: [],
  rejected: [],
};

export default async function AdminCompliancePage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const [requests, consent] = await Promise.all([getDataRequests(), getConsentOverview()]);
  const now = new Date().getTime();
  const open = requests.filter((r) => r.status === 'received' || r.status === 'in_progress');
  const overdue = open.filter((r) => new Date(r.due_at).getTime() < now).length;
  const ret = '/admin/compliance';
  const t = consent.totals;
  return (
    <>
      <AdminHeader title="Compliance" />
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi plain label="Open requests" value={String(open.length)} />
          <Kpi plain label="Overdue" value={String(overdue)} />
          <Kpi plain label="Consent granted" value={String(t.granted ?? 0)} />
          <Kpi plain label="Consent withdrawn" value={String(t.withdrawn ?? 0)} />
        </div>
        <Panel title="Data requests" hint="30 days to respond from the day received">
          {requests.length === 0 ? (
            <NoData>No requests logged. Log one when somebody emails to ask for their data.</NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Received</th>
                  <th className={th}>Who</th>
                  <th className={th}>Type</th>
                  <th className={th}>Due</th>
                  <th className={th}>Status</th>
                  <th className={th}>Update</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const isOpen = r.status === 'received' || r.status === 'in_progress';
                  const late = isOpen && new Date(r.due_at).getTime() < now;
                  return (
                    <tr key={r.id}>
                      <td className={td}>{shortDate(r.created_at)}</td>
                      <td className={`${td} text-fg`}>
                        {r.requester_email}
                        {r.workspace_id && (
                          <Link
                            href={`/admin/customers/${r.workspace_id}`}
                            className="ml-2 text-xs text-accent-text hover:underline focus-ring"
                          >
                            {r.workspace_name ?? 'Workspace'}
                          </Link>
                        )}
                        {r.note && <p className="text-xs text-fg-secondary">{r.note}</p>}
                      </td>
                      <td className={td}>{KIND[r.kind]}</td>
                      <td className={td}>
                        {late ? <Badge tone="danger">Overdue</Badge> : shortDate(r.due_at)}
                      </td>
                      <td className={td}>
                        <Badge
                          tone={
                            r.status === 'done'
                              ? 'success'
                              : r.status === 'rejected'
                                ? 'neutral'
                                : 'info'
                          }
                        >
                          {r.status.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className={td}>
                        {NEXT[r.status].map((n) => (
                          <form
                            key={n.to}
                            action={updateDataRequest}
                            className="mb-1 flex items-center gap-1.5"
                          >
                            <input type="hidden" name="return" value={ret} />
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="status" value={n.to} />
                            <input
                              name="note"
                              placeholder={
                                n.to === 'in_progress' ? 'Note (optional)' : 'What was done'
                              }
                              required={n.to !== 'in_progress'}
                              minLength={n.to === 'in_progress' ? undefined : 3}
                              aria-label={`Note for ${r.requester_email}`}
                              className={`${inputClass} h-7 w-36`}
                            />
                            <Button type="submit" size="sm" variant="secondary">
                              {n.label}
                            </Button>
                          </form>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <form
            action={createDataRequest}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <input type="hidden" name="return" value={ret} />
            <select name="kind" aria-label="Type" className={inputClass} defaultValue="export">
              {Object.entries(KIND).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <input
              name="email"
              type="email"
              required
              placeholder="Requester email"
              aria-label="Requester email"
              className={`${inputClass} w-56`}
            />
            <input
              name="note"
              maxLength={300}
              placeholder="Note (optional)"
              aria-label="Note"
              className={`${inputClass} min-w-48 flex-1`}
            />
            <Button type="submit" size="sm">
              Log request
            </Button>
          </form>
          <p className="mt-2 text-xs text-fg-secondary">
            This tracks the request and its deadline. Exporting or deleting the data itself is still
            done by hand for now, then marked done here.
          </p>
        </Panel>
        <Panel title="Research participant consent" hint="counts only, no names or notes">
          {consent.workspaces.length === 0 ? (
            <NoData>No participants recorded yet.</NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Workspace</th>
                  <th className={th}>Participants</th>
                  <th className={th}>Pending</th>
                  <th className={th}>Limited</th>
                  <th className={th}>Withdrawn</th>
                </tr>
              </thead>
              <tbody>
                {consent.workspaces.map((w) => (
                  <tr key={w.workspace_id}>
                    <td className={`${td} text-fg`}>
                      <Link
                        href={`/admin/customers/${w.workspace_id}`}
                        className="hover:underline focus-ring"
                      >
                        {w.name}
                      </Link>
                    </td>
                    <td className={td}>{w.participants}</td>
                    <td className={td}>{w.pending}</td>
                    <td className={td}>{w.limited}</td>
                    <td className={td}>{w.withdrawn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </AdminBody>
    </>
  );
}

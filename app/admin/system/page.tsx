import { Badge } from '@/shared/components/Badge';
import {
  AdminBody,
  AdminHeader,
  Kpi,
  NoData,
  Panel,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import { ago } from '@/modules/admin/ui';
import { getSystemHealth } from '@/modules/admin/server/platform-data';

export default async function AdminSystemPage() {
  const h = await getSystemHealth();
  const count = (s: string) => h.jobs.find((j) => j.status === s)?.n ?? 0;
  const total = h.jobs.reduce((n, j) => n + j.n, 0);
  const emailTotal = h.emails.reduce((n, e) => n + e.n, 0);
  return (
    <>
      <AdminHeader title="System health">
        <Badge tone="neutral">Last 7 days</Badge>
      </AdminHeader>
      <AdminBody>
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi plain label="Background jobs" value={String(total)} />
          <Kpi plain label="Failed jobs" value={String(count('failed'))} />
          <Kpi plain label="Emails sent" value={String(emailTotal)} />
          <Kpi plain label="Connections to reconnect" value={String(h.broken_connections.length)} />
        </div>
        <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
          <Panel title="Failed background jobs" hint="latest first">
            {h.failed_jobs.length === 0 ? (
              <NoData>No failed jobs in the last 7 days.</NoData>
            ) : (
              <ul className="flex flex-col gap-3 text-[13px]">
                {h.failed_jobs.map((j, i) => (
                  <li key={`${i}-${j.created_at}`}>
                    <p className="text-fg">
                      {j.kind}
                      <span className="text-fg-secondary">
                        {' '}
                        · {j.attempts} attempt{j.attempts === 1 ? '' : 's'} · {ago(j.created_at)}
                      </span>
                    </p>
                    <p className="truncate font-mono text-xs text-fg-secondary">
                      {j.error || 'No message'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Meeting and tool connections">
            {h.connections.length === 0 ? (
              <NoData>No connections yet.</NoData>
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Provider</th>
                    <th className={th}>Status</th>
                    <th className={th}>People</th>
                  </tr>
                </thead>
                <tbody>
                  {h.connections.map((c) => (
                    <tr key={`${c.provider}-${c.status}`}>
                      <td className={`${td} text-fg`}>{c.provider}</td>
                      <td className={td}>
                        <Badge tone={c.status === 'active' ? 'success' : 'warning'}>
                          {c.status === 'active' ? 'Active' : 'Needs reconnect'}
                        </Badge>
                      </td>
                      <td className={td}>{c.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {h.broken_connections.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 text-xs text-fg-secondary">
                {h.broken_connections.map((c, i) => (
                  <li key={`${c.provider}-${i}`} className="truncate">
                    {c.provider}: {c.error || 'no message'}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Emails sent" hint="by kind">
            {h.emails.length === 0 ? (
              <NoData>No emails logged.</NoData>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {h.emails.map((e) => (
                  <li key={e.kind} className="flex justify-between">
                    <span className="text-fg">{e.kind}</span>
                    <span className="text-fg-secondary">{e.n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Last seen" hint="signs the pipes are open">
            <ul className="flex flex-col gap-2 text-[13px]">
              <li className="flex justify-between">
                <span className="text-fg">Billing event from the payment provider</span>
                <span className="text-fg-secondary">{ago(h.last_billing_event)}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-fg">Analytics event from the live app</span>
                <span className="text-fg-secondary">{ago(h.last_analytics_event)}</span>
              </li>
            </ul>
          </Panel>
        </div>
      </AdminBody>
    </>
  );
}

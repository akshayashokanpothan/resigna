import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { AdminBody, AdminHeader, NoData, Panel } from '@/modules/analytics/admin/parts';
import { ago } from '@/modules/admin/ui';
import { getAlerts } from '@/modules/admin/server/platform-data';

const LINKS: Record<string, string> = {
  ai_failures: '/admin/ai',
  jobs_failed: '/admin/system',
  connection: '/admin/system',
  support_waiting: '/admin/support',
  data_request: '/admin/compliance',
  past_due: '/admin/billing',
  payment_failed: '/admin/billing',
  trial_ending: '/admin/billing',
};

export default async function AdminAlertsPage() {
  const alerts = await getAlerts();
  const high = alerts.filter((a) => a.severity === 'high').length;
  return (
    <>
      <AdminHeader title="Alerts" />
      <AdminBody>
        <Panel
          title={alerts.length === 0 ? 'All clear' : `${alerts.length} need attention`}
          hint={
            high > 0
              ? `${high} urgent · a daily email goes to owners and support around 9 AM IST`
              : 'a daily email goes to owners and support around 9 AM IST'
          }
        >
          {alerts.length === 0 ? (
            <NoData>
              Nothing needs attention: no overdue payments, failing AI runs, stuck jobs, waiting
              reports or due data requests.
            </NoData>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {alerts.map((a, i) => (
                <li key={`${a.kind}-${i}`} className="flex flex-wrap items-center gap-3 py-2.5">
                  <Badge tone={a.severity === 'high' ? 'danger' : 'warning'}>
                    {a.severity === 'high' ? 'Urgent' : 'Soon'}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-fg">{a.title}</p>
                    <p className="truncate text-xs text-fg-secondary">
                      {a.workspace_name ? `${a.workspace_name} · ` : ''}
                      {a.detail}
                    </p>
                  </div>
                  <span className="text-xs text-fg-secondary">{ago(a.at)}</span>
                  <Link
                    href={
                      a.workspace_id
                        ? `/admin/customers/${a.workspace_id}`
                        : (LINKS[a.kind] ?? '/admin')
                    }
                    className="text-xs text-accent-text hover:underline focus-ring"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <p className="text-xs text-fg-secondary">
          Alerts are worked out from live data each time this page opens, so they clear on their own
          once the cause is fixed.
        </p>
      </AdminBody>
    </>
  );
}

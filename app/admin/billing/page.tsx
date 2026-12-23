import Link from 'next/link';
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
import { Flash, PlanBadge, ago, inr, shortDate } from '@/modules/admin/ui';
import { getBillingOverview } from '@/modules/admin/server/platform-data';

function eventTone(type: string): 'success' | 'danger' | 'warning' | 'accent' | 'neutral' {
  if (/captured|charged|paid/.test(type)) return 'success';
  if (/fail/.test(type)) return 'danger';
  if (/cancel|halt|pause/.test(type)) return 'warning';
  if (/activated|authenticated|created/.test(type)) return 'accent';
  return 'neutral';
}

export default async function AdminBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const b = await getBillingOverview();
  const failed = b.events.filter((e) => eventTone(e.type) === 'danger');
  return (
    <>
      <AdminHeader title="Billing and revenue">
        <Badge tone="neutral">Estimated from seats × list price</Badge>
      </AdminHeader>
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi plain label="Monthly revenue (est.)" value={inr(b.mrr_inr)} />
          <Kpi plain label="Paying workspaces" value={String(b.active)} />
          <Kpi plain label="On trial" value={String(b.trialing)} />
          <Kpi plain label="Past due" value={String(b.past_due)} />
        </div>
        <div className="grid grid-cols-[1.5fr_1fr] gap-3 max-lg:grid-cols-1">
          <Panel title="Recent billing events" hint="from the payment provider">
            {b.events.length === 0 ? (
              <NoData>No billing events yet.</NoData>
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>When</th>
                    <th className={th}>Workspace</th>
                    <th className={th}>Event</th>
                    <th className={th}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {b.events.map((e) => (
                    <tr key={`${e.at}-${e.type}-${e.workspace_id}`}>
                      <td className={td}>{ago(e.at)}</td>
                      <td className={`${td} text-fg`}>
                        {e.workspace_id ? (
                          <Link
                            href={`/admin/customers/${e.workspace_id}`}
                            className="hover:underline focus-ring"
                          >
                            {e.name ?? 'Workspace'}
                          </Link>
                        ) : (
                          '–'
                        )}
                      </td>
                      <td className={td}>
                        <Badge tone={eventTone(e.type)}>{e.type}</Badge>
                      </td>
                      <td className={td}>{e.amount_inr != null ? inr(e.amount_inr) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
          <div className="flex flex-col gap-3">
            <Panel title="By plan">
              {b.by_plan.length === 0 ? (
                <NoData>No paying workspaces.</NoData>
              ) : (
                <ul className="flex flex-col gap-2 text-[13px]">
                  {b.by_plan.map((p) => (
                    <li key={p.plan} className="flex items-center justify-between">
                      <PlanBadge plan={p.plan} />
                      <span className="text-fg-secondary">
                        {p.count} · {inr(p.mrr)} / month
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-fg-secondary">
                {b.cancel_at_period_end} cancelling at period end · {b.canceled} cancelled in total
              </p>
            </Panel>
            <Panel title="Trials ending in 7 days">
              {b.trials_ending.length === 0 ? (
                <NoData>None.</NoData>
              ) : (
                <ul className="flex flex-col gap-2 text-[13px]">
                  {b.trials_ending.map((t) => (
                    <li key={t.workspace_id} className="flex justify-between gap-2">
                      <Link
                        href={`/admin/customers/${t.workspace_id}`}
                        className="truncate text-fg hover:underline focus-ring"
                      >
                        {t.name}
                      </Link>
                      <span className="shrink-0 text-fg-secondary">{shortDate(t.ends)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Failed payments" hint="in the latest events">
              {failed.length === 0 ? (
                <NoData>None.</NoData>
              ) : (
                <ul className="flex flex-col gap-2 text-[13px]">
                  {failed.map((e) => (
                    <li key={`${e.at}-${e.workspace_id}`} className="flex justify-between gap-2">
                      <span className="truncate text-fg">{e.name ?? 'Workspace'}</span>
                      <span className="shrink-0 text-fg-secondary">{ago(e.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
        <p className="text-xs text-fg-secondary">
          Plan changes and trial extensions are made on each customer&apos;s page, so they are
          logged against that workspace.
        </p>
      </AdminBody>
    </>
  );
}

import Link from 'next/link';
import {
  AdminBody,
  AdminHeader,
  Kpi,
  NoData,
  Panel,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import {
  Flash,
  PlanBadge,
  Pills,
  StatusBadge,
  ago,
  inputClass,
  shortDate,
  usd,
  withinDays,
} from '@/modules/admin/ui';
import { getCustomers } from '@/modules/admin/server/platform-data';

type Plan = '' | 'free' | 'pro' | 'atlas';
const PLANS: { id: Plan; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'free', label: 'Free' },
  { id: 'pro', label: 'Pro' },
  { id: 'atlas', label: 'Atlas' },
];

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 80);
  const plan: Plan = PLANS.some((p) => p.id === sp.plan) ? (sp.plan as Plan) : '';
  const rows = await getCustomers(q, plan);
  const all = plan || q ? await getCustomers('', '') : rows;
  const paying = all.filter((r) => r.status === 'active' && r.plan !== 'free').length;
  const trialing = all.filter((r) => r.status === 'trialing').length;
  const locked = all.filter((r) => r.locked).length;
  const fresh = all.filter((r) => withinDays(r.created_at, 30)).length;
  const href = (over: Record<string, string>) =>
    `/admin/customers?${new URLSearchParams(Object.entries({ q, plan, ...over }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <AdminHeader title="Customers">
        <form action="/admin/customers" className="flex gap-2">
          {plan && <input type="hidden" name="plan" value={plan} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search workspace or owner"
            aria-label="Search workspaces"
            className={inputClass}
          />
        </form>
      </AdminHeader>
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi
            plain
            label="Workspaces"
            value={all.length.toLocaleString()}
            delta={fresh ? { text: `+${fresh} in 30 days`, up: true } : null}
          />
          <Kpi plain label="Paying" value={paying.toLocaleString()} />
          <Kpi plain label="On trial" value={trialing.toLocaleString()} />
          <Kpi plain label="Locked" value={locked.toLocaleString()} />
        </div>
        <Panel title="Workspaces" hint={`${rows.length} shown`}>
          <div className="mb-3">
            <Pills label="Plan" items={PLANS} active={plan} href={(id) => href({ plan: id })} />
          </div>
          {rows.length === 0 ? (
            <NoData>No workspaces match.</NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Workspace</th>
                  <th className={th}>Owner</th>
                  <th className={th}>Plan</th>
                  <th className={th}>Seats</th>
                  <th className={th}>AI (30 days)</th>
                  <th className={th}>Last active</th>
                  <th className={th}>Created</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.workspace_id}>
                    <td className={`${td} font-medium text-fg`}>
                      <Link
                        href={`/admin/customers/${r.workspace_id}`}
                        className="hover:underline focus-ring"
                      >
                        {r.name}
                      </Link>
                    </td>
                    <td className={td}>{r.owner_email ?? '–'}</td>
                    <td className={td}>
                      <PlanBadge plan={r.plan} />
                    </td>
                    <td className={td}>
                      {r.members}
                      {r.seats ? ` / ${r.seats}` : ''}
                    </td>
                    <td className={td}>
                      {r.ai_runs_30d.toLocaleString()} runs · {usd(Number(r.ai_cost_30d))}
                    </td>
                    <td className={td}>{ago(r.last_active)}</td>
                    <td className={td}>{shortDate(r.created_at)}</td>
                    <td className={td}>
                      <StatusBadge status={r.status} locked={r.locked} />
                    </td>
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

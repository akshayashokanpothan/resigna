import Link from 'next/link';
import { notFound } from 'next/navigation';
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
import {
  Flash,
  PlanBadge,
  ReasonInput,
  StatusBadge,
  ago,
  inputClass,
  shortDate,
  usd,
} from '@/modules/admin/ui';
import { getCustomerDetail } from '@/modules/admin/server/platform-data';
import { extendTrial, lockWorkspace, setPlan, setWorkspaceAi } from '../../actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminCustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const d = await getCustomerDetail(id);
  if (!d.workspace) notFound();
  const ret = `/admin/customers/${id}`;
  const plan = d.plan;
  const paysByProvider = plan?.provider != null && ['active', 'past_due'].includes(plan.status);

  return (
    <>
      <AdminHeader title="Customers">
        <PlanBadge plan={plan?.plan ?? 'free'} />
        <StatusBadge status={plan?.status ?? 'none'} locked={Boolean(d.lock)} />
      </AdminHeader>
      <AdminBody>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/customers"
            className="text-xs text-fg-secondary hover:text-fg focus-ring"
          >
            ← All customers
          </Link>
          <span className="text-[13px] font-semibold text-fg">{d.workspace.name}</span>
          <span className="text-xs text-fg-secondary">
            owner {d.workspace.owner_email ?? '–'} · created {shortDate(d.workspace.created_at)}
          </span>
        </div>
        <Flash done={sp.done} error={sp.error} />
        {d.lock && (
          <p className="rounded-control bg-danger-subtle px-3 py-2 text-[13px] text-danger-text">
            Locked on {shortDate(d.lock.locked_at)}: {d.lock.reason}
          </p>
        )}
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi plain label="Members" value={String(d.members.length)} />
          <Kpi plain label="Projects" value={String(d.projects)} />
          <Kpi plain label="AI runs (30 days)" value={`${d.ai.runs}`} />
          <Kpi plain label="AI cost (30 days)" value={usd(Number(d.ai.cost_usd))} />
        </div>

        <div className="grid grid-cols-[1.4fr_1fr] gap-3 max-lg:grid-cols-1">
          <Panel title="Members" hint={`${d.transcription_minutes} transcription min in 30 days`}>
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Person</th>
                  <th className={th}>Role</th>
                  <th className={th}>Joined</th>
                  <th className={th}>Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {d.members.map((m) => (
                  <tr key={m.user_id}>
                    <td className={`${td} text-fg`}>
                      {m.name ? `${m.name} · ` : ''}
                      {m.email}
                    </td>
                    <td className={td}>{m.role}</td>
                    <td className={td}>{shortDate(m.joined_at)}</td>
                    <td className={td}>{ago(m.last_sign_in_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel
            title="Plan"
            hint={plan?.provider ? `paid through ${plan.provider}` : 'no payment provider'}
          >
            {plan ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
                <dt className="text-fg-secondary">Plan</dt>
                <dd className="text-fg">{plan.plan}</dd>
                <dt className="text-fg-secondary">Status</dt>
                <dd className="text-fg">{plan.status}</dd>
                <dt className="text-fg-secondary">Seats</dt>
                <dd className="text-fg">{plan.seats ?? '–'}</dd>
                <dt className="text-fg-secondary">Billing</dt>
                <dd className="text-fg">{plan.billing_interval ?? '–'}</dd>
                <dt className="text-fg-secondary">Trial ends</dt>
                <dd className="text-fg">{shortDate(plan.trial_ends_at)}</dd>
                <dt className="text-fg-secondary">Period ends</dt>
                <dd className="text-fg">
                  {shortDate(plan.current_period_end)}
                  {plan.cancel_at_period_end ? ' (cancels then)' : ''}
                </dd>
              </dl>
            ) : (
              <NoData>No plan row.</NoData>
            )}
          </Panel>
        </div>

        <Panel title="Admin actions" hint="every change needs a reason and is logged">
          <div className="flex flex-col gap-4">
            <form action={lockWorkspace} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="workspace" value={id} />
              <input type="hidden" name="return" value={ret} />
              <input type="hidden" name="lock" value={d.lock ? '0' : '1'} />
              <span className="w-28 text-[13px] text-fg">
                {d.lock ? 'Unlock' : 'Lock workspace'}
              </span>
              <ReasonInput />
              <Button type="submit" size="sm" variant={d.lock ? 'secondary' : 'danger'}>
                {d.lock ? 'Unlock' : 'Lock'}
              </Button>
            </form>
            <form action={extendTrial} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="workspace" value={id} />
              <input type="hidden" name="return" value={ret} />
              <span className="w-28 text-[13px] text-fg">Extend trial</span>
              <input
                name="days"
                type="number"
                min={1}
                max={90}
                defaultValue={7}
                aria-label="Days"
                className={`${inputClass} w-20`}
              />
              <ReasonInput />
              <Button type="submit" size="sm" variant="secondary" disabled={paysByProvider}>
                Extend
              </Button>
            </form>
            <form action={setPlan} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="workspace" value={id} />
              <input type="hidden" name="return" value={ret} />
              <span className="w-28 text-[13px] text-fg">Change plan</span>
              <select
                name="plan"
                defaultValue={plan?.plan ?? 'free'}
                aria-label="Plan"
                className={inputClass}
              >
                <option value="free">Free</option>
                <option value="pro">Pro (free of charge)</option>
                <option value="atlas">Atlas (free of charge)</option>
              </select>
              <ReasonInput />
              <Button type="submit" size="sm" variant="secondary" disabled={paysByProvider}>
                Change
              </Button>
            </form>
            {paysByProvider && (
              <p className="text-xs text-fg-secondary">
                This workspace pays through a subscription, so trial and plan changes are made in
                the payment provider.
              </p>
            )}
            <form action={setWorkspaceAi} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="workspace" value={id} />
              <input type="hidden" name="return" value={ret} />
              <span className="w-28 text-[13px] text-fg">AI settings</span>
              <select
                name="enabled"
                defaultValue={d.ai_settings?.ai_enabled === false ? '0' : '1'}
                aria-label="AI"
                className={inputClass}
                disabled={!d.ai_settings}
              >
                <option value="1">AI on</option>
                <option value="0">AI off</option>
              </select>
              <input
                name="cap"
                type="number"
                step="0.01"
                min={0}
                required
                defaultValue={d.ai_settings?.monthly_cap_usd ?? ''}
                placeholder="Monthly cap (USD)"
                aria-label="Monthly cap in USD"
                className={`${inputClass} w-44`}
                disabled={!d.ai_settings}
              />
              <ReasonInput />
              <Button type="submit" size="sm" variant="secondary" disabled={!d.ai_settings}>
                Save
              </Button>
            </form>
          </div>
        </Panel>

        <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-1">
          <Panel title="Support reports">
            {d.reports.length === 0 ? (
              <NoData>None.</NoData>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {d.reports.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-fg">
                      #{r.ref} {r.title}
                    </span>
                    <Badge tone="neutral">{r.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Billing events">
            {d.events.length === 0 ? (
              <NoData>None.</NoData>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {d.events.map((e) => (
                  <li key={`${e.at}-${e.type}`} className="flex justify-between gap-2">
                    <span className="truncate text-fg">{e.type}</span>
                    <span className="shrink-0 text-fg-secondary">{ago(e.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Admin history">
            {d.audit.length === 0 ? (
              <NoData>None.</NoData>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {d.audit.map((a) => (
                  <li key={`${a.at}-${a.action}`}>
                    <span className="text-fg">{a.action}</span>
                    <span className="text-fg-secondary">
                      {' '}
                      · {a.admin ?? 'admin'} · {ago(a.at)}
                    </span>
                    {a.reason && <p className="text-xs text-fg-secondary">{a.reason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </AdminBody>
    </>
  );
}

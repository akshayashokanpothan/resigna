import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import {
  AdminBody,
  AdminHeader,
  BarRow,
  Kpi,
  NoData,
  Panel,
  RangePills,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import { Flash, ago, usd } from '@/modules/admin/ui';
import { getAiOverview } from '@/modules/admin/server/platform-data';
import { parseDays } from '@/modules/analytics/server/admin-data';

export default async function AdminAiPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const days = parseDays(sp.days);
  const a = await getAiOverview(days);
  const rate = a.runs ? Math.round((a.failed / a.runs) * 1000) / 10 : 0;
  const maxDay = Math.max(1, ...a.daily.map((d) => d.runs));
  return (
    <>
      <AdminHeader title="AI usage and cost">
        <RangePills base="/admin/ai" days={days} />
      </AdminHeader>
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi
            plain
            label={`AI runs (${days} days)`}
            value={a.runs.toLocaleString()}
            series={a.daily.map((d) => d.runs)}
          />
          <Kpi
            plain
            label="Cost"
            value={usd(Number(a.cost_usd))}
            series={a.daily.map((d) => Number(d.cost))}
          />
          <Kpi plain label="Failure rate" value={`${rate}%`} />
          <Kpi plain label="Transcription minutes" value={Number(a.minutes).toLocaleString()} />
        </div>
        <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
          <Panel title="By engine and model" hint="cost in USD">
            {a.by_provider.length === 0 ? (
              <NoData>No AI runs in this period.</NoData>
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Provider</th>
                    <th className={th}>Model</th>
                    <th className={th}>Runs</th>
                    <th className={th}>Failed</th>
                    <th className={th}>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {a.by_provider.map((p) => (
                    <tr key={`${p.provider}-${p.model}`}>
                      <td className={`${td} text-fg`}>{p.provider}</td>
                      <td className={`${td} font-mono text-xs`}>{p.model}</td>
                      <td className={td}>{p.runs.toLocaleString()}</td>
                      <td className={td}>
                        {p.failed ? <span className="text-danger-text">{p.failed}</span> : '0'}
                      </td>
                      <td className={td}>{usd(Number(p.cost_usd))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
          <Panel title="By task" hint="runs">
            {a.by_task.length === 0 ? (
              <NoData>No AI runs.</NoData>
            ) : (
              <ul>
                {a.by_task.map((t) => (
                  <BarRow
                    key={t.task}
                    label={t.task}
                    value={t.runs}
                    max={a.by_task[0]?.runs ?? 1}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <Panel
          title="Workspaces using AI the most"
          hint="open one to change its AI settings or cap"
        >
          {a.by_workspace.length === 0 ? (
            <NoData>No AI runs.</NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Workspace</th>
                  <th className={th}>Runs</th>
                  <th className={th}>Cost</th>
                  <th className={th}>Monthly cap</th>
                  <th className={th}>AI</th>
                </tr>
              </thead>
              <tbody>
                {a.by_workspace.map((w) => (
                  <tr key={w.workspace_id}>
                    <td className={`${td} text-fg`}>
                      <Link
                        href={`/admin/customers/${w.workspace_id}`}
                        className="hover:underline focus-ring"
                      >
                        {w.name}
                      </Link>
                    </td>
                    <td className={td}>{w.runs.toLocaleString()}</td>
                    <td className={td}>{usd(Number(w.cost_usd))}</td>
                    <td className={td}>
                      {w.monthly_cap_usd != null ? usd(Number(w.monthly_cap_usd)) : 'No cap'}
                    </td>
                    <td className={td}>
                      <Badge tone={w.ai_enabled === false ? 'danger' : 'success'}>
                        {w.ai_enabled === false ? 'Off' : 'On'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <div className="grid grid-cols-[1.4fr_1fr] gap-3 max-lg:grid-cols-1">
          <Panel title="Latest failures">
            {a.failures.length === 0 ? (
              <NoData>No failures in this period.</NoData>
            ) : (
              <ul className="flex flex-col gap-3 text-[13px]">
                {a.failures.map((f) => (
                  <li key={`${f.created_at}-${f.task}`}>
                    <p className="text-fg">
                      {f.task} · {f.provider}
                      <span className="text-fg-secondary">
                        {' '}
                        · {f.workspace ?? 'workspace'} · {ago(f.created_at)}
                      </span>
                    </p>
                    <p className="truncate font-mono text-xs text-fg-secondary">
                      {f.error || 'No message'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Runs per day">
            <div className="flex h-28 items-end gap-0.5" role="img" aria-label="AI runs per day">
              {a.daily.map((d) => (
                <span
                  key={d.d}
                  title={`${d.d}: ${d.runs}`}
                  className="flex-1 rounded-t-xs bg-accent"
                  style={{
                    height: `${Math.max(3, (d.runs / maxDay) * 100)}%`,
                    opacity: d.runs ? 1 : 0.2,
                  }}
                />
              ))}
            </div>
          </Panel>
        </div>
      </AdminBody>
    </>
  );
}

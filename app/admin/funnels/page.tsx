import Link from 'next/link';
import {
  AdminBody,
  AdminHeader,
  GaChip,
  NoData,
  Panel,
  RangePills,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import { getFunnel, parseDays } from '@/modules/analytics/server/admin-data';

export default async function AdminFunnelsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const days = parseDays((await searchParams).days);
  const f = await getFunnel(days);
  const top = Math.max(1, f.steps[0]?.count ?? 0);
  return (
    <>
      <AdminHeader title="Pages & funnels">
        <GaChip />
        <RangePills base="/admin/funnels" days={days} />
      </AdminHeader>
      <AdminBody>
        <div className="grid grid-cols-[1fr_1.3fr] gap-3 max-lg:grid-cols-1">
          <Panel title="Activation funnel" hint={`last ${days} days`}>
            {top <= 1 && f.steps.every((s) => s.count === 0) ? (
              <NoData />
            ) : (
              <ol>
                {f.steps.map((s, i) => {
                  const pct = Math.round((s.count / top) * 100);
                  return (
                    <li key={s.label} className="mb-3 last:mb-0">
                      <div className="mb-1 flex justify-between text-[13px]">
                        <span className="text-fg">
                          {i + 1}. {s.label}
                        </span>
                        <span className="text-fg-secondary">
                          {s.count.toLocaleString()} people · {pct}%
                        </span>
                      </div>
                      <div className="h-5 overflow-hidden rounded-xs bg-layer-selected">
                        <div
                          className="h-full bg-accent"
                          style={{ width: `${Math.max(pct, s.count ? 2 : 0)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
          <Panel title="Pages" hint="sorted by views">
            {f.pages.length === 0 ? (
              <NoData />
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Page</th>
                    <th className={th}>Views</th>
                    <th className={th}>Visitors</th>
                    <th className={th}>Rage clicks</th>
                  </tr>
                </thead>
                <tbody>
                  {f.pages.map((p) => (
                    <tr key={p.path}>
                      <td className={`${td} font-mono text-xs text-fg`}>
                        <Link
                          href={`/admin/pages?surface=app&path=${encodeURIComponent(p.path)}`}
                          className="hover:underline focus-ring"
                        >
                          {p.path}
                        </Link>
                      </td>
                      <td className={td}>{p.views.toLocaleString()}</td>
                      <td className={td}>{p.visitors.toLocaleString()}</td>
                      <td className={td}>
                        {p.rage ? <span className="text-danger-text">{p.rage}</span> : '0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </AdminBody>
    </>
  );
}

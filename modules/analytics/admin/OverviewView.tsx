import Link from 'next/link';
import { delta, formatDuration, getOverview, type Surface } from '../server/admin-data';
import {
  AdminBody,
  AdminHeader,
  BarRow,
  GaChip,
  Kpi,
  LineChart,
  NoData,
  Panel,
  RangePills,
  td,
  th,
} from './parts';

/** Overview for the product (app) or the marketing website: totals, trend, pages, sources. */
export async function OverviewView({ surface, days }: { surface: Surface; days: number }) {
  const o = await getOverview(surface, days);
  const isApp = surface === 'app';
  const empty = o.pageviews === 0;
  const maxFeature = Math.max(1, ...o.top_pages.map((p) => p.views));
  return (
    <>
      <AdminHeader title={isApp ? 'Overview' : 'Website'}>
        <GaChip />
        <RangePills base={isApp ? '/admin' : '/admin/website'} days={days} />
      </AdminHeader>
      <AdminBody>
        <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
          <Kpi
            label={isApp ? 'Active users' : 'Visitors'}
            value={o.visitors.toLocaleString()}
            delta={delta(o.visitors, o.visitors_prev)}
            series={o.daily.map((d) => d.visitors)}
          />
          <Kpi
            label="Sessions"
            value={o.sessions.toLocaleString()}
            delta={delta(o.sessions, o.sessions_prev)}
            series={o.daily.map((d) => d.sessions)}
          />
          <Kpi
            label="Page views"
            value={o.pageviews.toLocaleString()}
            delta={delta(o.pageviews, o.pageviews_prev)}
          />
          <Kpi
            label="Median session"
            value={formatDuration(o.median_seconds)}
            delta={o.rage_clicks ? { text: `${o.rage_clicks} rage clicks`, up: false } : null}
          />
        </div>
        {empty ? (
          <Panel title="No data yet">
            <NoData>
              {isApp
                ? 'Events appear after people use the GA version. The tracker never runs on beta or local builds.'
                : 'Events appear after visitors accept analytics on the GA website.'}
            </NoData>
          </Panel>
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1fr] gap-3 max-lg:grid-cols-1">
              <Panel title="Visitors per day" hint={`last ${days} days`}>
                <LineChart data={o.daily} />
              </Panel>
              {isApp ? (
                <Panel title="Devices" hint="sessions">
                  <ul>
                    {o.devices.map((d) => (
                      <BarRow
                        key={d.device}
                        label={d.device}
                        value={d.sessions}
                        max={Math.max(...o.devices.map((x) => x.sessions))}
                      />
                    ))}
                  </ul>
                </Panel>
              ) : (
                <Panel title="Sources" hint="visitors">
                  <ul>
                    {o.sources.map((s) => (
                      <BarRow
                        key={s.source}
                        label={s.source}
                        value={s.visitors}
                        max={Math.max(...o.sources.map((x) => x.visitors))}
                      />
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
              <Panel title="Top pages" hint="views">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={th}>Page</th>
                      <th className={th}>Views</th>
                      <th className={th}>Visitors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.top_pages.map((p) => (
                      <tr key={p.path}>
                        <td className={`${td} font-mono text-xs text-fg`}>
                          <Link
                            href={`/admin/pages?surface=${surface}&path=${encodeURIComponent(p.path)}`}
                            className="hover:underline focus-ring"
                          >
                            {p.path}
                          </Link>
                        </td>
                        <td className={td}>{p.views.toLocaleString()}</td>
                        <td className={td}>{p.visitors.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <span className="sr-only">{maxFeature}</span>
              </Panel>
              <Panel title="Recent activity" hint="latest">
                <table className="w-full">
                  <tbody>
                    {o.recent.map((r, i) => (
                      <tr key={i}>
                        <td className={`${td} text-fg`}>{r.who ?? 'Visitor'}</td>
                        <td className={td}>
                          {r.kind === 'rage_click' ? 'Rage clicks on' : 'Opened'}{' '}
                          <span className="font-mono text-xs">{r.path}</span>
                        </td>
                        <td className={`${td} text-right`}>
                          {new Date(r.created_at).toLocaleTimeString('en', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>
          </>
        )}
      </AdminBody>
    </>
  );
}

import { istDate } from '@/shared/utils/ist';
import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { cn } from '@/shared/utils/cn';
import { HeatmapCanvas } from '@/modules/analytics/admin/HeatmapCanvas';
import {
  AdminBody,
  AdminHeader,
  BarRow,
  GaChip,
  Kpi,
  NoData,
  Panel,
  RangePills,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import {
  delta,
  getPageHeatmap,
  getPageLayout,
  getPageScreen,
  getPageDetail,
  getPages,
  parseDays,
  type Surface,
} from '@/modules/analytics/server/admin-data';

type Sort = 'views' | 'visitors' | 'clicks' | 'rage';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'views', label: 'Views' },
  { id: 'visitors', label: 'Visitors' },
  { id: 'clicks', label: 'Clicks' },
  { id: 'rage', label: 'Rage clicks' },
];

function Pills<T extends string>({
  label,
  items,
  active,
  href,
}: {
  label: string;
  items: { id: T; label: string }[];
  active: T;
  href: (id: T) => string;
}) {
  return (
    <nav aria-label={label} className="flex gap-1">
      {items.map((i) => (
        <Link
          key={i.id}
          href={href(i.id)}
          aria-current={i.id === active ? 'true' : undefined}
          className={cn(
            'rounded-pill px-2.5 py-1 text-xs focus-ring',
            i.id === active
              ? 'bg-layer-selected font-medium text-fg'
              : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export default async function AdminPagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    days?: string;
    surface?: string;
    sort?: string;
    path?: string;
    device?: string;
    user?: string;
  }>;
}) {
  const sp = await searchParams;
  const days = parseDays(sp.days);
  const surface: Surface = sp.surface === 'website' ? 'website' : 'app';
  const sort: Sort = SORTS.some((s) => s.id === sp.sort) ? (sp.sort as Sort) : 'views';
  const device = sp.device === 'mobile' ? 'mobile' : 'desktop';
  const user = sp.user && /^[0-9a-f-]{36}$/i.test(sp.user) ? sp.user : undefined;
  const qs = (over: Record<string, string | undefined>) =>
    `/admin/pages?${new URLSearchParams(
      Object.entries({
        days: String(days),
        surface,
        sort,
        path: sp.path,
        device,
        user,
        ...over,
      }).filter(([, v]) => v) as [string, string][],
    )}`;

  const surfaces = [
    { id: 'app' as const, label: 'App' },
    { id: 'website' as const, label: 'Website' },
  ];

  if (sp.path) {
    const path = sp.path;
    const [d, heat, layout, screen] = await Promise.all([
      getPageDetail(path, surface, days),
      getPageHeatmap(path, surface, days, device, user ?? null),
      getPageLayout(path, surface, device),
      getPageScreen(path, surface, device),
    ]);
    const maxRef = d.referrers[0]?.n ?? 1;
    return (
      <>
        <AdminHeader title="Pages">
          <GaChip />
          <RangePills base="/admin/pages" days={days} params={{ surface, path, device, user }} />
        </AdminHeader>
        <AdminBody>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={qs({ path: undefined })}
              className="text-xs text-fg-secondary hover:text-fg focus-ring"
            >
              ← All pages
            </Link>
            <span className="font-mono text-[13px] text-fg">{path}</span>
            <Badge tone="neutral">{surface === 'app' ? 'App' : 'Website'}</Badge>
          </div>
          <div className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">
            <Kpi
              label="Views"
              value={d.views.toLocaleString()}
              delta={delta(d.views, d.views_prev)}
              series={d.daily.map((x) => x.views)}
            />
            <Kpi label="Visitors" value={d.visitors.toLocaleString()} />
            <Kpi label="Clicks" value={d.clicks.toLocaleString()} />
            <Kpi label="Rage clicks" value={d.rage.toLocaleString()} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-[13px] font-semibold text-fg">Where people click</h2>
            <nav aria-label="Person" className="flex max-w-[60%] flex-wrap gap-1">
              <Link
                href={qs({ user: undefined })}
                aria-current={!user ? 'true' : undefined}
                className={cn(
                  'rounded-pill px-2.5 py-1 text-xs focus-ring',
                  !user
                    ? 'bg-layer-selected font-medium text-fg'
                    : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                )}
              >
                Everyone
              </Link>
              {d.people
                .filter((p) => p.user_id)
                .map((p) => (
                  <Link
                    key={p.user_id}
                    href={qs({ user: p.user_id ?? undefined })}
                    aria-current={p.user_id === user ? 'true' : undefined}
                    className={cn(
                      'rounded-pill px-2.5 py-1 text-xs focus-ring',
                      p.user_id === user
                        ? 'bg-layer-selected font-medium text-fg'
                        : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                    )}
                  >
                    {p.who}
                  </Link>
                ))}
            </nav>
            <span className="flex-1" />
            <Pills
              label="Device"
              items={[
                { id: 'desktop', label: 'Desktop' },
                { id: 'mobile', label: 'Mobile' },
              ]}
              active={device}
              href={(id) => qs({ device: id })}
            />
          </div>
          <div className="flex gap-3 max-lg:flex-col">
            <Panel
              title="Click heatmap"
              hint="blue = few, red = many · research content is never captured"
              className="min-w-0 flex-1 overflow-x-auto"
            >
              {heat.clicks === 0 ? (
                <NoData>No clicks on this page for this device yet.</NoData>
              ) : (
                <HeatmapCanvas
                  heat={heat}
                  device={device}
                  path={path}
                  layout={layout}
                  screen={screen}
                />
              )}
            </Panel>
            <div className="flex w-72 shrink-0 flex-col gap-3 max-lg:w-auto">
              <Panel title="Top clicked elements" hint="by type, no text">
                {heat.elements.length === 0 ? (
                  <NoData>No clicks yet.</NoData>
                ) : (
                  <ul>
                    {heat.elements.map((e) => (
                      <BarRow
                        key={e.element}
                        label={e.element}
                        value={e.n}
                        max={heat.elements[0]?.n ?? 1}
                      />
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Scroll depth" hint="sessions reaching">
                {heat.scroll.length === 0 ? (
                  <NoData>No scroll data.</NoData>
                ) : (
                  <ul>
                    {heat.scroll.map((s) => (
                      <BarRow
                        key={s.depth}
                        label={`${s.depth}%`}
                        value={s.share}
                        max={100}
                        suffix="%"
                      />
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
          <div className="grid grid-cols-[1.4fr_1fr] gap-3 max-lg:grid-cols-1">
            <Panel title="Who visited" hint="most views first">
              {d.people.length === 0 ? (
                <NoData />
              ) : (
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={th}>Person</th>
                      <th className={th}>Views</th>
                      <th className={th}>Clicks</th>
                      <th className={th}>Last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.people.map((p) => (
                      <tr key={p.user_id ?? p.who}>
                        <td className={`${td} text-fg`}>
                          {p.user_id ? (
                            <Link
                              href={qs({ user: p.user_id })}
                              className="hover:underline focus-ring"
                            >
                              {p.who}
                            </Link>
                          ) : (
                            p.who
                          )}
                        </td>
                        <td className={td}>{p.views.toLocaleString()}</td>
                        <td className={td}>{p.clicks.toLocaleString()}</td>
                        <td className={td}>{istDate(p.last_seen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
            <Panel title="Where they came from" hint="referrer">
              {d.referrers.length === 0 ? (
                <NoData />
              ) : (
                <ul>
                  {d.referrers.map((r) => (
                    <BarRow key={r.source} label={r.source} value={r.n} max={maxRef} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </AdminBody>
      </>
    );
  }

  const rows = (await getPages(surface, days)).sort((a, b) => b[sort] - a[sort]);
  return (
    <>
      <AdminHeader title="Pages">
        <GaChip />
        <RangePills base="/admin/pages" days={days} params={{ surface, sort }} />
      </AdminHeader>
      <AdminBody>
        <div className="flex flex-wrap items-center gap-3">
          <Pills
            label="Surface"
            items={surfaces}
            active={surface}
            href={(id) => qs({ surface: id })}
          />
          <span className="ml-auto text-xs text-fg-secondary">Sort by</span>
          <Pills label="Sort" items={SORTS} active={sort} href={(id) => qs({ sort: id })} />
        </div>
        <Panel
          title={surface === 'app' ? 'App pages' : 'Website pages'}
          hint="open a page for its heatmap"
        >
          {rows.length === 0 ? (
            <NoData />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Page</th>
                  <th className={th}>Views</th>
                  <th className={th}>Visitors</th>
                  <th className={th}>Clicks</th>
                  <th className={th}>Avg scroll</th>
                  <th className={th}>Rage clicks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.path}>
                    <td className={`${td} font-mono text-xs text-fg`}>
                      <Link href={qs({ path: p.path })} className="hover:underline focus-ring">
                        {p.path}
                      </Link>
                    </td>
                    <td className={td}>{p.views.toLocaleString()}</td>
                    <td className={td}>{p.visitors.toLocaleString()}</td>
                    <td className={td}>{p.clicks.toLocaleString()}</td>
                    <td className={td}>{p.avg_scroll ? `${p.avg_scroll}%` : '–'}</td>
                    <td className={td}>
                      {p.rage ? <span className="text-danger-text">{p.rage}</span> : '0'}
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

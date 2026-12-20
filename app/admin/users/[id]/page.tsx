import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { cn } from '@/shared/utils/cn';
import {
  AdminBody,
  AdminHeader,
  GaChip,
  NoData,
  Panel,
  td,
  th,
} from '@/modules/analytics/admin/parts';
import { formatDuration, getUserTimeline } from '@/modules/analytics/server/admin-data';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ session?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const t = await getUserTimeline(id);
  if (!t.user) notFound();
  const current = t.sessions.find((s) => s.session_id === sp.session) ?? t.sessions[0];
  const events = t.events.filter((e) => e.session_id === current?.session_id).reverse();
  const clicks = events.filter((e) => e.kind === 'click' || e.kind === 'rage_click').length;
  return (
    <>
      <AdminHeader title={t.user.name ?? t.user.email}>
        <GaChip />
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1 text-xs text-fg-secondary hover:text-fg focus-ring"
        >
          <ArrowLeft size={13} aria-hidden="true" /> All users
        </Link>
      </AdminHeader>
      <AdminBody>
        <div className="grid grid-cols-[320px_1fr] gap-3 max-lg:grid-cols-1">
          <div className="flex flex-col gap-3">
            <Panel title="Profile">
              <dl className="text-[13px]">
                <div className="flex justify-between py-1">
                  <dt className="text-fg-secondary">Email</dt>
                  <dd className="text-fg">{t.user.email}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="text-fg-secondary">Joined</dt>
                  <dd className="text-fg">
                    {new Date(t.user.joined).toLocaleDateString('en', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="text-fg-secondary">Sessions tracked</dt>
                  <dd className="text-fg">{t.sessions.length}</dd>
                </div>
              </dl>
            </Panel>
            <Panel title="Sessions" hint="pick one to see its clicks">
              {t.sessions.length === 0 ? (
                <NoData />
              ) : (
                <ul>
                  {t.sessions.map((s) => (
                    <li key={s.session_id}>
                      <Link
                        href={`/admin/users/${id}?session=${s.session_id}`}
                        aria-current={s.session_id === current?.session_id ? 'true' : undefined}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-[13px] focus-ring',
                          s.session_id === current?.session_id
                            ? 'bg-layer-selected text-fg'
                            : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                        )}
                      >
                        <span>
                          {new Date(s.started).toLocaleString('en', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-xs">
                          {formatDuration(s.seconds)} · {s.pageviews} pages
                          {s.rage ? (
                            <span className="text-danger-text"> · {s.rage} rage</span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <Panel
            title="Session timeline"
            hint={current ? `${formatDuration(current.seconds)} · ${clicks} clicks` : undefined}
          >
            {events.length === 0 ? (
              <NoData />
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Time</th>
                    <th className={th}>What happened</th>
                    <th className={th}>Where</th>
                    <th className={th}>Click position</th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {events.map((e, i) => (
                    <tr key={i}>
                      <td className={`${td} font-mono text-xs`}>
                        {new Date(e.created_at).toLocaleTimeString('en', { hour12: false })}
                      </td>
                      <td className={`${td} text-fg`}>
                        {e.kind === 'pageview'
                          ? 'Opened page'
                          : e.kind === 'rage_click'
                            ? 'Rage clicks'
                            : 'Clicked'}
                        {e.element && e.kind !== 'pageview' ? ` “${e.element}”` : ''}
                      </td>
                      <td className={`${td} font-mono text-xs`}>{e.path}</td>
                      <td className={`${td} font-mono text-xs`}>
                        {e.x_pct != null && e.y_px != null
                          ? `${e.x_pct}% across, ${e.y_px}px down`
                          : ''}
                      </td>
                      <td className={td}>
                        {e.kind === 'rage_click' ? (
                          <Badge tone="danger">Friction</Badge>
                        ) : e.kind === 'pageview' ? (
                          <Badge tone="accent">Page</Badge>
                        ) : null}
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

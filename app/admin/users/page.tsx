import Link from 'next/link';
import { Avatar } from '@/shared/components/Avatar';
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
import { formatDuration, getUsers, parseDays } from '@/modules/analytics/server/admin-data';

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const days = parseDays(sp.days);
  const q = (sp.q ?? '').slice(0, 80);
  const users = await getUsers(days, q);
  return (
    <>
      <AdminHeader title="Users">
        <GaChip />
        <RangePills base="/admin/users" days={days} params={{ q }} />
      </AdminHeader>
      <AdminBody>
        <form action="/admin/users" className="flex gap-2">
          <input type="hidden" name="days" value={days} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by name or email"
            aria-label="Search users"
            className="h-8 w-72 rounded-control border border-border-strong bg-transparent px-3 text-sm text-fg placeholder:text-fg-muted focus-ring"
          />
        </form>
        <Panel
          title="Signed-in users"
          hint="only people who use the GA app; usage data off = not listed"
        >
          {users.length === 0 ? (
            <NoData />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>User</th>
                  <th className={th}>Last seen</th>
                  <th className={th}>Sessions</th>
                  <th className={th}>Page views</th>
                  <th className={th}>Time in app</th>
                  <th className={th}>Rage clicks</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.user_id}>
                    <td className={td}>
                      <Link
                        href={`/admin/users/${u.user_id}`}
                        className="flex items-center gap-2 text-fg hover:underline focus-ring"
                      >
                        <Avatar name={u.name ?? u.email} size="sm" />
                        <span>
                          {u.name ?? u.email}
                          {u.name && (
                            <span className="block text-xs text-fg-secondary">{u.email}</span>
                          )}
                        </span>
                      </Link>
                    </td>
                    <td className={td}>
                      {new Date(u.last_seen).toLocaleDateString('en', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className={td}>{u.sessions}</td>
                    <td className={td}>{u.pageviews}</td>
                    <td className={td}>{formatDuration(u.active_seconds)}</td>
                    <td className={td}>
                      {u.rage_clicks ? (
                        <span className="text-danger-text">{u.rage_clicks}</span>
                      ) : (
                        '0'
                      )}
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

import Link from 'next/link';
import { AdminBody, AdminHeader, NoData, Panel, td, th } from '@/modules/analytics/admin/parts';
import { ago } from '@/modules/admin/ui';
import { getAuditLog } from '@/modules/admin/server/platform-data';

export default async function AdminAuditPage() {
  const rows = await getAuditLog(200);
  return (
    <>
      <AdminHeader title="Audit log" />
      <AdminBody>
        <Panel
          title="Everything admins changed"
          hint="latest 200 · cannot be edited from the panel"
        >
          {rows.length === 0 ? (
            <NoData>
              No admin changes yet. Locking a workspace, changing a plan or replying to a report is
              recorded here.
            </NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Admin</th>
                  <th className={th}>Action</th>
                  <th className={th}>Target</th>
                  <th className={th}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.at}-${r.action}-${r.target_id}`}>
                    <td className={td} title={new Date(r.at).toISOString()}>
                      {ago(r.at)}
                    </td>
                    <td className={td}>{r.admin_email ?? '–'}</td>
                    <td className={`${td} font-mono text-xs text-fg`}>{r.action}</td>
                    <td className={td}>
                      {r.workspace_id ? (
                        <Link
                          href={`/admin/customers/${r.workspace_id}`}
                          className="hover:underline focus-ring"
                        >
                          {r.workspace_name ?? 'Workspace'}
                        </Link>
                      ) : (
                        r.target_type
                      )}
                    </td>
                    <td className={td}>{r.reason ?? '–'}</td>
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

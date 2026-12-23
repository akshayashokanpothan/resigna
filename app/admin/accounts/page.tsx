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
import { Flash, ago, inputClass, shortDate } from '@/modules/admin/ui';
import { getAccounts } from '@/modules/admin/server/platform-data';
import { setAccountDisabled } from '../actions';

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 80);
  const rows = await getAccounts(q);
  const ret = `/admin/accounts${q ? `?q=${encodeURIComponent(q)}` : ''}`;
  const disabled = rows.filter((r) => r.disabled).length;
  const unconfirmed = rows.filter((r) => !r.confirmed).length;
  return (
    <>
      <AdminHeader title="Accounts">
        <form action="/admin/accounts">
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name or email"
            aria-label="Search accounts"
            className={inputClass}
          />
        </form>
      </AdminHeader>
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-1">
          <Kpi plain label="Accounts" value={rows.length.toLocaleString()} />
          <Kpi plain label="Email not confirmed" value={unconfirmed.toLocaleString()} />
          <Kpi plain label="Disabled" value={disabled.toLocaleString()} />
        </div>
        <Panel title="People" hint="a disabled account cannot sign in">
          {rows.length === 0 ? (
            <NoData>No accounts match.</NoData>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Person</th>
                  <th className={th}>Workspaces</th>
                  <th className={th}>Joined</th>
                  <th className={th}>Last sign-in</th>
                  <th className={th}>Status</th>
                  <th className={th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id}>
                    <td className={`${td} text-fg`}>
                      {r.name ? `${r.name} · ` : ''}
                      {r.email}
                      {r.is_admin && (
                        <Badge tone="accent" className="ml-2">
                          Admin
                        </Badge>
                      )}
                    </td>
                    <td className={td}>{r.workspaces}</td>
                    <td className={td}>{shortDate(r.created_at)}</td>
                    <td className={td}>{ago(r.last_sign_in_at)}</td>
                    <td className={td}>
                      {r.disabled ? (
                        <Badge tone="danger">Disabled</Badge>
                      ) : r.confirmed ? (
                        <Badge tone="success">Active</Badge>
                      ) : (
                        <Badge tone="warning">Unconfirmed</Badge>
                      )}
                    </td>
                    <td className={td}>
                      {!r.is_admin && (
                        <form action={setAccountDisabled} className="flex items-center gap-1.5">
                          <input type="hidden" name="user" value={r.user_id} />
                          <input type="hidden" name="return" value={ret} />
                          <input type="hidden" name="disable" value={r.disabled ? '0' : '1'} />
                          <input
                            name="reason"
                            required
                            minLength={3}
                            maxLength={200}
                            placeholder="Reason"
                            aria-label={`Reason for ${r.email}`}
                            className={`${inputClass} h-7 w-32`}
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant={r.disabled ? 'secondary' : 'ghost'}
                          >
                            {r.disabled ? 'Enable' : 'Disable'}
                          </Button>
                        </form>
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

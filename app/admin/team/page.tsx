import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { AdminBody, AdminHeader, Panel, td, th } from '@/modules/analytics/admin/parts';
import { Flash, ReasonInput, inputClass, shortDate } from '@/modules/admin/ui';
import { getAdminRole, getTeam } from '@/modules/admin/server/platform-data';
import { removeAdmin, setAdminRole } from '../actions';

const ROLES = [
  {
    id: 'owner',
    label: 'Owner',
    about: 'Everything, including plans, AI settings, disabling accounts, controls and this team.',
  },
  {
    id: 'support',
    label: 'Support',
    about: 'Customers (lock, extend trial), reports and replies, announcements, data requests.',
  },
  { id: 'analyst', label: 'Analyst', about: 'Read only. Sees every page, changes nothing.' },
] as const;

export default async function AdminTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const [team, me] = await Promise.all([getTeam(), getAdminRole()]);
  const ret = '/admin/team';
  return (
    <>
      <AdminHeader title="Admin team">
        <Badge tone="accent">You are {me}</Badge>
      </AdminHeader>
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <Panel title="Roles">
          <ul className="grid gap-2 md:grid-cols-3">
            {ROLES.map((r) => (
              <li key={r.id} className="rounded-control border border-border p-3">
                <p className="text-[13px] font-semibold text-fg">{r.label}</p>
                <p className="text-xs text-fg-secondary">{r.about}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="People with admin access">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Email</th>
                <th className={th}>Role</th>
                <th className={th}>Added</th>
                <th className={th}>Remove</th>
              </tr>
            </thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.user_id}>
                  <td className={`${td} text-fg`}>{m.email}</td>
                  <td className={td}>
                    <form action={setAdminRole} className="flex items-center gap-1.5">
                      <input type="hidden" name="return" value={ret} />
                      <input type="hidden" name="email" value={m.email} />
                      <select
                        name="role"
                        defaultValue={m.role}
                        aria-label={`Role for ${m.email}`}
                        className={`${inputClass} h-7`}
                      >
                        {ROLES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <input
                        name="reason"
                        required
                        minLength={3}
                        maxLength={200}
                        placeholder="Reason"
                        aria-label={`Reason for ${m.email}`}
                        className={`${inputClass} h-7 w-32`}
                      />
                      <Button type="submit" size="sm" variant="secondary">
                        Save
                      </Button>
                    </form>
                  </td>
                  <td className={td}>{shortDate(m.created_at)}</td>
                  <td className={td}>
                    <form action={removeAdmin} className="flex items-center gap-1.5">
                      <input type="hidden" name="return" value={ret} />
                      <input type="hidden" name="user" value={m.user_id} />
                      <input
                        name="reason"
                        required
                        minLength={3}
                        maxLength={200}
                        placeholder="Reason"
                        aria-label={`Reason to remove ${m.email}`}
                        className={`${inputClass} h-7 w-32`}
                      />
                      <Button type="submit" size="sm" variant="danger">
                        Remove
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <form
            action={setAdminRole}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <input type="hidden" name="return" value={ret} />
            <input
              name="email"
              type="email"
              required
              placeholder="Email of an existing account"
              aria-label="Email"
              className={`${inputClass} w-64`}
            />
            <select name="role" aria-label="Role" className={inputClass} defaultValue="support">
              {ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <ReasonInput />
            <Button type="submit" size="sm">
              Add admin
            </Button>
          </form>
          <p className="mt-2 text-xs text-fg-secondary">
            The person needs a Resigna account first. There must always be at least one owner.
          </p>
        </Panel>
      </AdminBody>
    </>
  );
}

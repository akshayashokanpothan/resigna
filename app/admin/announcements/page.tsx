import { toISTInputValue } from '@/shared/utils/ist';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { AdminBody, AdminHeader, NoData, Panel } from '@/modules/analytics/admin/parts';
import { Flash, ReasonInput, inputClass, shortDate } from '@/modules/admin/ui';
import { getAnnouncements, type Announcement } from '@/modules/admin/server/platform-data';
import { saveAnnouncement } from '../actions';

const KINDS = [
  { id: 'info', label: 'Notice' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'release', label: 'New release' },
] as const;
const TONE = { info: 'info', maintenance: 'warning', release: 'accent' } as const;

/** A date-time value for <input type="datetime-local">, in IST. */
const local = (iso: string | null) => (iso ? toISTInputValue(iso) : '');

function state(a: Announcement, now: number) {
  if (!a.active) return 'Ended';
  if (new Date(a.starts_at).getTime() > now) return 'Scheduled';
  if (a.ends_at && new Date(a.ends_at).getTime() <= now) return 'Ended';
  return 'Live';
}

export default async function AdminAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const items = await getAnnouncements();
  const now = new Date().getTime();
  const ret = '/admin/announcements';
  return (
    <>
      <AdminHeader title="Announcements" />
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <Panel
          title="New announcement"
          hint="shown as a banner at the top of the app until it ends"
        >
          <form action={saveAnnouncement} className="flex flex-col gap-2">
            <input type="hidden" name="return" value={ret} />
            <div className="flex flex-wrap gap-2">
              <select name="kind" aria-label="Type" className={inputClass} defaultValue="info">
                {KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
              <input
                name="title"
                required
                maxLength={120}
                placeholder="Title, e.g. Planned maintenance on Sunday 2 AM"
                aria-label="Title"
                className={`${inputClass} min-w-72 flex-1`}
              />
            </div>
            <textarea
              name="body"
              maxLength={600}
              rows={2}
              placeholder="Details (optional)"
              aria-label="Details"
              className="rounded-control border border-border-strong bg-transparent px-2 py-1.5 text-[13px] text-fg placeholder:text-fg-muted focus-ring"
            />
            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-secondary">
              <label className="flex items-center gap-1.5">
                Starts (IST)
                <input type="datetime-local" name="starts" className={inputClass} />
              </label>
              <label className="flex items-center gap-1.5">
                Ends (IST)
                <input type="datetime-local" name="ends" className={inputClass} />
              </label>
              <span>Leave the start empty to publish now.</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ReasonInput />
              <Button type="submit" size="sm">
                Publish
              </Button>
            </div>
          </form>
        </Panel>
        <Panel title="All announcements">
          {items.length === 0 ? (
            <NoData>No announcements yet.</NoData>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {items.map((a) => {
                const st = state(a, now);
                return (
                  <li key={a.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={TONE[a.kind]}>{KINDS.find((k) => k.id === a.kind)?.label}</Badge>
                      <Badge tone={st === 'Live' ? 'success' : 'neutral'}>{st}</Badge>
                      <span className="text-[13px] font-medium text-fg">{a.title}</span>
                      <span className="ml-auto text-xs text-fg-secondary">
                        {shortDate(a.starts_at)} to {a.ends_at ? shortDate(a.ends_at) : 'no end'}
                      </span>
                    </div>
                    {a.body && <p className="mt-1 text-xs text-fg-secondary">{a.body}</p>}
                    <form
                      action={saveAnnouncement}
                      className="mt-2 flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="return" value={ret} />
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="kind" value={a.kind} />
                      <input type="hidden" name="title" value={a.title} />
                      <input type="hidden" name="body" value={a.body} />
                      <input type="hidden" name="starts" value={local(a.starts_at)} />
                      <input type="hidden" name="ends" value={local(a.ends_at)} />
                      <input type="hidden" name="active" value={a.active ? '0' : '1'} />
                      <ReasonInput />
                      <Button type="submit" size="sm" variant="secondary">
                        {a.active ? 'End now' : 'Turn back on'}
                      </Button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </AdminBody>
    </>
  );
}

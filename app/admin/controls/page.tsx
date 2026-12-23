import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { AdminBody, AdminHeader, NoData, Panel } from '@/modules/analytics/admin/parts';
import { Flash, ReasonInput, ago, inputClass } from '@/modules/admin/ui';
import { getEngineSwitches, getFeatureFlags } from '@/modules/admin/server/platform-data';
import { saveFeatureFlag, setEngineSwitch } from '../actions';

const ENGINES = {
  motif: {
    name: 'Motif',
    about:
      'Everyday AI for paid workspaces. Off means they use Resigna Basic until you switch it on.',
  },
  chorus: {
    name: 'Chorus',
    about: 'The deep engine for the heavier tasks. Off means no deep runs are offered or started.',
  },
} as const;

export default async function AdminControlsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const [engines, flags] = await Promise.all([getEngineSwitches(), getFeatureFlags()]);
  const ret = '/admin/controls';
  return (
    <>
      <AdminHeader title="Controls" />
      <AdminBody>
        <Flash done={sp.done} error={sp.error} />
        <Panel
          title="AI engines"
          hint="the kill switch, for everyone at once, takes effect on the next run"
        >
          <ul className="flex flex-col divide-y divide-border">
            {engines.map((e) => {
              const meta = ENGINES[e.engine];
              return (
                <li key={e.engine} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-fg">{meta.name}</span>
                    <Badge tone={e.enabled ? 'success' : 'danger'}>
                      {e.enabled ? 'On' : 'Off'}
                    </Badge>
                    {!e.enabled && e.reason && (
                      <span className="text-xs text-fg-secondary">
                        {e.reason} · {ago(e.updated_at)}
                      </span>
                    )}
                  </div>
                  <p className="mb-2 text-xs text-fg-secondary">{meta.about}</p>
                  <form action={setEngineSwitch} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="return" value={ret} />
                    <input type="hidden" name="engine" value={e.engine} />
                    <input type="hidden" name="enabled" value={e.enabled ? '0' : '1'} />
                    <ReasonInput />
                    <Button type="submit" size="sm" variant={e.enabled ? 'danger' : 'secondary'}>
                      {e.enabled ? `Switch ${meta.name} off` : `Switch ${meta.name} on`}
                    </Button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Feature flags" hint="read by the app; owners only">
          {flags.length === 0 ? (
            <NoData>
              No flags yet. Add one below, then read it in code with isFeatureEnabled.
            </NoData>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {flags.map((f) => (
                <li key={f.key} className="flex flex-wrap items-center gap-2 py-2.5">
                  <code className="font-mono text-xs text-fg">{f.key}</code>
                  <Badge tone={f.enabled ? 'success' : 'neutral'}>{f.enabled ? 'On' : 'Off'}</Badge>
                  <span className="min-w-0 flex-1 truncate text-xs text-fg-secondary">
                    {f.description}
                  </span>
                  <form action={saveFeatureFlag} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="return" value={ret} />
                    <input type="hidden" name="key" value={f.key} />
                    <input type="hidden" name="description" value="" />
                    <input type="hidden" name="enabled" value={f.enabled ? '0' : '1'} />
                    <ReasonInput />
                    <Button type="submit" size="sm" variant="secondary">
                      {f.enabled ? 'Turn off' : 'Turn on'}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form
            action={saveFeatureFlag}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <input type="hidden" name="return" value={ret} />
            <input
              name="key"
              required
              pattern="[a-z0-9][a-z0-9_.\-]{1,59}"
              placeholder="new-flag-key"
              aria-label="Flag key"
              className={`${inputClass} w-44 font-mono`}
            />
            <input
              name="description"
              maxLength={160}
              placeholder="What it controls"
              aria-label="Description"
              className={`${inputClass} w-56`}
            />
            <select name="enabled" aria-label="Start as" className={inputClass} defaultValue="0">
              <option value="0">Start off</option>
              <option value="1">Start on</option>
            </select>
            <ReasonInput />
            <Button type="submit" size="sm">
              Add flag
            </Button>
          </form>
        </Panel>
      </AdminBody>
    </>
  );
}

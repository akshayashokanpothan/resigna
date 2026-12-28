'use client';

import Link from 'next/link';
import { Lock } from '@/shared/icons';
import { SPEND_LIMIT_CHOICES } from '@/modules/agent';
import { useAISettings, useSaveAgentDefaults, type WorkspaceAISettings } from '@/modules/ai';
import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace, useWorkspaceAccess } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { Switch } from '@/shared/components/Choice';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Select } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { SettingsGroup, SettingsRow } from './SettingsRows';

const usd = (n: number) => `$${n.toFixed(2)}`;

/** Settings → R-Agent: where it always stops, when it uses Chorus, and what it may spend. */
export function AgentSettings() {
  const { workspace } = useFirstWorkspace();
  const settings = useAISettings(workspace?.id);
  if (settings.isError) return <NetworkError onRetry={() => void settings.refetch()} />;
  if (!settings.data) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading R-Agent settings</span>
        <Skeleton className="h-28 w-full rounded-card" />
        <Skeleton className="h-28 w-full rounded-card" />
      </div>
    );
  }
  return <Form settings={settings.data} />;
}

function AlwaysAsks() {
  return (
    <Badge>
      <Lock size={11} aria-hidden="true" />
      Always asks
    </Badge>
  );
}

function Form({ settings: s }: { settings: WorkspaceAISettings & { spend: number } }) {
  const { user } = useCurrentUser();
  const { canManage } = useWorkspaceAccess();
  const save = useSaveAgentDefaults(s, user?.id);
  const locked = !canManage || !user || save.isPending;
  // Shows the new choice at once; a failed save falls back to what is stored.
  const agent = { ...s.agent, ...(save.isPending ? save.variables : {}) };
  const atlas = s.planName === 'atlas';
  const deep = s.deepRunsLimit !== null;
  const limits = [...new Set([...SPEND_LIMIT_CHOICES, agent.spendLimitUsd])].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-8">
      <SettingsGroup title="When it stops for you">
        <SettingsRow
          label="Before anything becomes knowledge"
          description="Evidence, themes and insights wait for a person. This can’t be turned off."
        >
          <AlwaysAsks />
        </SettingsRow>
        <SettingsRow
          label="Before anything leaves Resigna"
          description="Tickets wait for a person who sees the exact text. This can’t be turned off."
        >
          <AlwaysAsks />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Chorus, the deeper engine">
        <SettingsRow
          label="Draft insights with Chorus"
          description={
            deep
              ? 'Sets what a new plan starts with. You can still change it for each run.'
              : 'Deep runs come with the Pro and Atlas plans.'
          }
        >
          <Switch
            label="Draft insights with Chorus"
            hideLabel
            checked={deep && agent.chorusInsights}
            onCheckedChange={(chorusInsights) => save.mutate({ chorusInsights })}
            disabled={locked || !deep}
          />
        </SettingsRow>
        <SettingsRow
          label="Check findings with Chorus"
          description="Looks for findings that say more than their quotes. The rule checks always run."
        >
          <Badge tone="accent">Atlas</Badge>
          <Switch
            label="Check findings with Chorus"
            hideLabel
            checked={atlas && agent.chorusCheck}
            onCheckedChange={(chorusCheck) => save.mutate({ chorusCheck })}
            disabled={locked || !atlas}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Limits">
        {s.plan === 'free' ? (
          <SettingsRow
            label="Runs are free on Resigna Basic"
            description="The Free plan works on one goal at a time."
          />
        ) : (
          <>
            <SettingsRow
              label="Most one run may spend"
              description="It stops and asks when it gets there."
              htmlFor="agent-run-limit"
            >
              <Select
                id="agent-run-limit"
                size="sm"
                className="w-28"
                value={String(agent.spendLimitUsd)}
                onChange={(e) => save.mutate({ spendLimitUsd: Number(e.target.value) })}
                disabled={locked}
              >
                {limits.map((l) => (
                  <option key={l} value={String(l)}>
                    {usd(l)}
                  </option>
                ))}
              </Select>
            </SettingsRow>
            <SettingsRow
              label="Most the workspace may spend in a month"
              description={
                <>
                  Runs and every other AI task together. Change it in{' '}
                  <Link
                    href={ROUTES.settingsSection('ai')}
                    className="text-accent-text hover:underline focus-ring"
                  >
                    AI settings
                  </Link>
                  .
                </>
              }
            >
              <span className="text-[13px] text-fg-secondary">
                {usd(s.spend)} of {usd(s.monthlyCapUsd)}
              </span>
            </SettingsRow>
          </>
        )}
        {s.deepRunsLimit !== null && (
          <SettingsRow
            label="Deep runs this month"
            description="From your plan. Without any left, runs use Motif instead."
          >
            <span className="text-[13px] text-fg-secondary">
              {s.deepRunsUsed} of {s.deepRunsLimit} used
            </span>
          </SettingsRow>
        )}
      </SettingsGroup>

      {!canManage && (
        <p className="type-body-sm text-fg-secondary">Owners and admins can change these.</p>
      )}
    </div>
  );
}

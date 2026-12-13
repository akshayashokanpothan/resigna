'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace } from '@/modules/workspace';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { Button } from '@/shared/components/Button';
import { Checkbox, Radio, RadioGroup, Switch } from '@/shared/components/Choice';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { Skeleton } from '@/shared/components/Skeleton';
import { toast } from '@/shared/utils/toast';
import { loadAISettings, saveAISettings, spendThisMonth } from '../repositories/ai.repository';
import { AI_ENGINES, EARLY_ACCESS_ENGINE } from '../engine';

/** Whether this server can run early-access AI (it has the engine's key). */
const EARLY_ACCESS_AVAILABLE = process.env.NEXT_PUBLIC_EARLY_ACCESS_AI === '1';
import type { DeepMode, WorkspacePlan } from '../types';

const key = (workspaceId: string) => ['ai-settings', workspaceId] as const;

function usd(n: number) {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** Workspace AI settings: on or off, monthly cap, and what AI may see. */
export function AISettingsPanel() {
  const { workspace } = useFirstWorkspace();
  const queryClient = useQueryClient();
  const workspaceId = workspace?.id;

  const settings = useQuery({
    queryKey: key(workspaceId ?? ''),
    enabled: !!workspaceId,
    queryFn: async () => {
      const supabase = createBrowserSupabaseClient();
      const [s, spend] = await Promise.all([
        loadAISettings(supabase, workspaceId!),
        spendThisMonth(supabase, workspaceId!),
      ]);
      return { ...s, spend };
    },
  });

  if (settings.isLoading || !workspaceId) {
    return (
      <div className="flex flex-col gap-3 p-6" role="status">
        <span className="sr-only">Loading AI settings</span>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (settings.isError || !settings.data) {
    return <p className="p-6 type-body-sm text-danger-text">Could not load AI settings.</p>;
  }

  return (
    <AISettingsForm
      key={`${settings.data.aiEnabled}-${settings.data.monthlyCapUsd}-${settings.data.earlyAccessAi}-${settings.data.deepMode}`}
      workspaceId={workspaceId}
      initialEnabled={settings.data.aiEnabled}
      initialCap={settings.data.monthlyCapUsd}
      initialEarlyAccess={settings.data.earlyAccessAi}
      initialDeepMode={settings.data.deepMode}
      hasDeepRuns={settings.data.deepRunsLimit !== null}
      spend={settings.data.spend}
      plan={settings.data.plan}
      onSaved={() => void queryClient.invalidateQueries({ queryKey: key(workspaceId) })}
    />
  );
}

function AISettingsForm({
  workspaceId,
  initialEnabled,
  initialCap,
  initialEarlyAccess,
  initialDeepMode,
  hasDeepRuns,
  spend,
  plan,
  onSaved,
}: {
  workspaceId: string;
  initialEnabled: boolean;
  initialCap: number;
  initialEarlyAccess: boolean;
  initialDeepMode: DeepMode;
  hasDeepRuns: boolean;
  spend: number;
  plan: WorkspacePlan;
  onSaved: () => void;
}) {
  const [earlyAccess, setEarlyAccess] = useState(initialEarlyAccess);
  const [consented, setConsented] = useState(false);
  const engine = earlyAccess ? EARLY_ACCESS_ENGINE : AI_ENGINES[plan];
  const { user } = useCurrentUser();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [cap, setCap] = useState(String(initialCap));
  const [deepMode, setDeepMode] = useState<DeepMode>(initialDeepMode);
  const save = useMutation({
    mutationFn: () =>
      saveAISettings(
        createBrowserSupabaseClient(),
        {
          workspaceId,
          aiEnabled: enabled,
          monthlyCapUsd: Number(cap),
          earlyAccessAi: earlyAccess,
          deepMode,
        },
        user!.id,
      ),
    onSuccess: () => {
      onSaved();
      toast.success('AI settings saved');
    },
    onError: (error) =>
      toast.error(
        'Could not save. Only workspace owners and admins can change AI settings.',
        error,
      ),
  });

  // Turning early-access AI on needs the consent box ticked; keeping it on does not.
  const needsConsent = earlyAccess && !initialEarlyAccess && !consented;
  const capNumber = Number(cap);
  const capInvalid =
    cap.trim() === '' || !Number.isFinite(capNumber) || capNumber < 0 || capNumber > 10000;

  return (
    <form
      className="flex max-w-xl flex-col gap-5 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!capInvalid && user) save.mutate();
      }}
    >
      <div className="flex items-start gap-3">
        <Sparkles size={18} className="mt-0.5 text-accent-text" aria-hidden="true" />
        <div>
          <h2 className="type-heading-sm text-fg">AI assistance</h2>
          <p className="type-body-sm text-fg-secondary">
            AI suggests; you decide. Nothing AI makes is saved without a person accepting it, and
            every suggestion links to its evidence.
          </p>
        </div>
      </div>

      <Notification tone="info" title="What AI does in Resigna">
        On a source’s AI suggestions tab, AI suggests evidence, observations, tags and possible
        personal data. Each suggestion points to the exact words and says why. Nothing is saved as
        research until someone accepts it.
      </Notification>

      <div className="flex flex-col gap-1 rounded-control border border-border px-4 py-3">
        <p className="type-label text-fg">
          {engine.planName}: {engine.name}
        </p>
        <p className="type-body-sm text-fg-secondary">{engine.about}</p>
      </div>

      <Switch
        label="Allow AI in this workspace"
        description="AI only reads evidence that passes your consent rules: never participants who withdrew, and participants with limited or pending consent, or sensitive sources, only where a study allows it. It sees participant codes, never names."
        checked={enabled}
        onCheckedChange={setEnabled}
      />

      {EARLY_ACCESS_AVAILABLE && (
        <div className="flex flex-col gap-3">
          <Switch
            label="Use Motif (early access)"
            description="Better suggestions from an AI model instead of Resigna Basic's word rules. Off by default."
            checked={earlyAccess}
            onCheckedChange={(on) => {
              setEarlyAccess(on);
              setConsented(false);
            }}
          />
          {earlyAccess && !initialEarlyAccess && (
            <Notification tone="warning" title="Before you turn this on">
              <p>
                Motif sends text from your sources to its AI provider, a company outside Resigna
                (named on our Privacy page). Only text that passes your consent rules is sent: never
                participants who withdrew, and participants with limited or pending consent, or
                sensitive sources, only where a study allows it. It sees participant codes, never
                names. It is an early-access engine, so suggestions can be wrong; nothing is saved
                until a person accepts it. You can turn it off at any time.
              </p>
              <div className="mt-2">
                <Checkbox
                  label={`I am allowed to share this workspace's research text with Motif's AI provider.`}
                  checked={consented}
                  onChange={(e) => setConsented(e.target.checked)}
                />
              </div>
            </Notification>
          )}
        </div>
      )}

      {hasDeepRuns && (
        <RadioGroup legend="When a task needs deeper thinking">
          <Radio
            name="deep-mode"
            label="Ask me first"
            description="Before a heavy task, choose between Motif and Chorus, the deeper engine."
            checked={deepMode === 'ask'}
            onChange={() => setDeepMode('ask')}
          />
          <Radio
            name="deep-mode"
            label="Switch automatically"
            description="Resigna moves to Chorus on its own, says so in the progress steps, then carries on. Uses one deep run each time."
            checked={deepMode === 'auto'}
            onChange={() => setDeepMode('auto')}
          />
        </RadioGroup>
      )}

      {(plan === 'paid' || earlyAccess) && (
        <Field
          id="ai-cap"
          label="Monthly AI limit (US dollars)"
          helperText={`Used this month: ${usd(spend)}. AI stops when the limit is reached.`}
          error={capInvalid ? 'Enter an amount from 0 to 10,000' : undefined}
        >
          <Input
            type="number"
            min={0}
            max={10000}
            step="0.01"
            inputMode="decimal"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            className="w-40"
          />
        </Field>
      )}

      <div>
        <Button
          type="submit"
          isLoading={save.isPending}
          loadingText="Saving…"
          disabled={capInvalid || needsConsent}
        >
          Save AI settings
        </Button>
      </div>
    </form>
  );
}

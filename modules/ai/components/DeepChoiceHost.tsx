'use client';

import { useEffect, useState } from 'react';
import { Brain, Sparkles } from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace } from '@/modules/workspace';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { Button } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { Dialog } from '@/shared/components/Dialog';
import { cn } from '@/shared/utils/cn';
import {
  setRememberAutoSwitch,
  useDeepChoiceStore,
  type DeepChoiceRequest,
} from '../hooks/use-ai-run';
import { loadAISettings, saveAISettings } from '../repositories/ai.repository';

/**
 * Asks, once per heavy task, whether to stay on Motif or move to Chorus (the deeper engine).
 * Shown only in "Ask first" mode (Settings → AI). Mounted once in the app shell.
 */
export function DeepChoiceHost() {
  const pending = useDeepChoiceStore((s) => s.pending);
  const { workspace } = useFirstWorkspace();
  const { user } = useCurrentUser();

  // "Don't ask again" switches the workspace to automatic. Owners and admins can save it;
  // for anyone else the save is refused and this run simply carries on with their choice.
  useEffect(() => {
    if (!workspace?.id || !user?.id) return;
    const workspaceId = workspace.id;
    const userId = user.id;
    setRememberAutoSwitch(async () => {
      try {
        const supabase = createBrowserSupabaseClient();
        const current = await loadAISettings(supabase, workspaceId);
        await saveAISettings(supabase, { ...current, deepMode: 'auto' }, userId);
      } catch {
        // Not allowed to change workspace settings: the choice still applies to this run.
      }
    });
  }, [workspace?.id, user?.id]);

  return pending ? <DeepChoiceDialog key={pending.id} pending={pending} /> : null;
}

function DeepChoiceDialog({ pending }: { pending: DeepChoiceRequest }) {
  const [pick, setPick] = useState<'chorus' | 'standard'>('chorus');
  const [remember, setRemember] = useState(false);
  const { deepRunsLeft, deepRunsLimit } = pending;
  const finish = (choice: 'chorus' | 'standard' | null) => pending.resolve(choice, remember);

  return (
    <Dialog
      open
      onClose={() => finish(null)}
      title="This one needs more thinking"
      description="It may take a deeper engine than the usual. Which would you like?"
      size="md"
    >
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Engine" className="flex flex-col gap-2">
          <EngineOption
            selected={pick === 'standard'}
            onSelect={() => setPick('standard')}
            icon={<Sparkles size={16} aria-hidden="true" />}
            name="Keep Motif"
            tag="Standard"
            text="Fast, and does not use a deep run. May be less thorough on a long or tangled source."
          />
          <EngineOption
            selected={pick === 'chorus'}
            onSelect={() => setPick('chorus')}
            icon={<Brain size={16} aria-hidden="true" />}
            name="Switch to Chorus"
            tag="Deeper"
            text="Takes longer and reads more carefully. Recommended for this one."
          />
        </div>
        {pick === 'chorus' && (
          <p className="type-body-sm text-fg-secondary">
            Uses 1 deep run: {deepRunsLeft} of {deepRunsLimit} left this cycle.
          </p>
        )}
        <Checkbox
          label="Don’t ask again: switch automatically when a task needs it"
          description="You can change this any time in Settings → AI."
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => finish(null)}>
            Cancel
          </Button>
          <Button onClick={() => finish(pick)}>Continue</Button>
        </div>
      </div>
    </Dialog>
  );
}

function EngineOption({
  selected,
  onSelect,
  icon,
  name,
  tag,
  text,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  name: string;
  tag: string;
  text: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex flex-col gap-1 rounded-control border px-4 py-3 text-left focus-ring',
        'transition-colors duration-fast ease-standard',
        selected ? 'border-accent bg-layer-selected' : 'border-border hover:bg-layer-hover',
      )}
    >
      <span className="flex items-center gap-2 type-label text-fg">
        {icon}
        {name}
        <span className="rounded-full border border-border px-2 text-[11px] text-fg-secondary">
          {tag}
        </span>
      </span>
      <span className="type-body-sm text-fg-secondary">{text}</span>
    </button>
  );
}

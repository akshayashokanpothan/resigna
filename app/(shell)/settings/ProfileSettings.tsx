'use client';

import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace } from '@/modules/workspace';
import { Skeleton } from '@/shared/components/Skeleton';
import { SettingsGroup, SettingsRow } from './SettingsRows';

/** Settings → Profile: who is signed in. Editing comes later. */
export function ProfileSettings() {
  const { user } = useCurrentUser();
  const { workspace } = useFirstWorkspace();

  if (!user) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading your profile</span>
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  const value = (text: string) => <span className="text-[13px] text-fg-secondary">{text}</span>;

  return (
    <SettingsGroup title="Account" description="Changing your name and email comes soon.">
      <SettingsRow label="Name">{value(user.name ?? 'Not set')}</SettingsRow>
      <SettingsRow label="Email" description="You sign in with this address.">
        {value(user.email ?? '')}
      </SettingsRow>
      {workspace && <SettingsRow label="Workspace">{value(workspace.name)}</SettingsRow>}
    </SettingsGroup>
  );
}

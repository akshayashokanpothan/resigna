'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { Card } from '@/shared/components/Card';
import { EmptyState } from '@/shared/components/EmptyState';
import { Tabs, type TabItem } from '@/shared/components/Tabs';
import { AISettingsPanel } from '@/modules/ai';

const TABS: TabItem[] = [
  { id: 'account', label: 'Account' },
  { id: 'workspace', label: 'Workspace', disabled: true },
  { id: 'ai', label: 'AI' },
  { id: 'integrations', label: 'Integrations', disabled: true },
  { id: 'billing', label: 'Billing', disabled: true },
];

export function SettingsTabs() {
  const requested = useSearchParams().get('tab');
  const [tab, setTab] = useState(
    TABS.some((t) => t.id === requested && !t.disabled) ? requested! : 'account',
  );
  return (
    <Tabs label="Settings sections" items={TABS} value={tab} onValueChange={setTab}>
      {(selected) => (
        <Card padding="none">
          {selected === 'ai' ? (
            <AISettingsPanel />
          ) : (
            <EmptyState
              size="compact"
              icon={UserRound}
              title="Account settings are coming soon"
              description="You'll manage your name, email, password and sign-in methods here."
            />
          )}
        </Card>
      )}
    </Tabs>
  );
}

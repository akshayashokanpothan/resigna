import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SettingsTabs } from './SettingsTabs';

export const metadata: Metadata = {
  title: 'Settings',
};

export default function SettingsPage() {
  return (
    <>
      <h1 className="sr-only">Settings</h1>
      <Suspense>
        <SettingsTabs />
      </Suspense>
    </>
  );
}

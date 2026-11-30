'use client';

import { WorkspaceOverview } from '@/modules/knowledge';

export default function OverviewPage() {
  return (
    <>
      <h1 className="sr-only">Overview</h1>
      <WorkspaceOverview />
    </>
  );
}

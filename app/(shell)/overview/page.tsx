'use client';

import { WorkspaceOverview } from '@/modules/knowledge';
import { PageHeader } from '@/shared/components/PageHeader';

export default function OverviewPage() {
  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <PageHeader
        title="Overview"
        description="What your research is telling you across projects, and what to do next."
      />
      <WorkspaceOverview />
    </div>
  );
}

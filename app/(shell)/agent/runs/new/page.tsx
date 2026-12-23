import { Suspense } from 'react';
import { RunPlanPage } from '@/modules/agent';

export default function NewRunPage() {
  return (
    <Suspense>
      <RunPlanPage />
    </Suspense>
  );
}

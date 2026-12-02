'use client';

import { Suspense } from 'react';
import { AgentPage } from '@/modules/agent';

export default function RAgentPage() {
  return (
    <>
      <h1 className="sr-only">R-Agent</h1>
      <Suspense>
        <AgentPage />
      </Suspense>
    </>
  );
}

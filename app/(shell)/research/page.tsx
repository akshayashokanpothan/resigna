'use client';

import { Suspense } from 'react';
import { ResearchSearch } from '@/modules/research';

export default function ResearchPage() {
  return (
    <>
      <h1 className="sr-only">Research</h1>
      <Suspense>
        <ResearchSearch />
      </Suspense>
    </>
  );
}

import { LoadingState } from '@/shared/components/LoadingState';
import { Skeleton } from '@/shared/components/Skeleton';

/**
 * Shown immediately when a sidebar or project link is clicked, while the next page loads,
 * so a click always gets instant feedback instead of the old page sitting still.
 * Mirrors the panel layout: a tab row, then list rows.
 */
export default function ShellLoading() {
  return (
    <div aria-busy="true">
      <div className="flex h-11 items-center gap-2 border-b border-border px-4">
        <Skeleton className="h-6 w-24 rounded-pill" />
        <Skeleton className="h-6 w-20 rounded-pill" />
      </div>
      <LoadingState type="list" count={6} label="Loading page" />
    </div>
  );
}

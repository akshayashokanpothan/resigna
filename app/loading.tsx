import { NameStory } from '@/shared/components/NameStory';

/**
 * Shown while Resigna starts up outside the app shell (sign-in, sign-up): the name story,
 * Research, Signal & Design merging into Resigna. Pages inside the shell keep their
 * skeletons (app/(shell)/loading.tsx); research work uses <SignalLoader>.
 */
export default function RootLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas" aria-busy="true">
      <NameStory size="large" srLabel="Loading Resigna" />
    </main>
  );
}

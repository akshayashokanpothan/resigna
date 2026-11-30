import { SignalLoader } from '@/shared/components/SignalLoader';

/**
 * Shown while Resigna starts up outside the app shell (sign-in, sign-up). The short
 * version of "From Fragments to Signal": general loading shouldn't imply research synthesis.
 * Pages inside the shell keep their skeletons (app/(shell)/loading.tsx).
 */
export default function RootLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas" aria-busy="true">
      <SignalLoader size="large" variant="short" srLabel="Loading Resigna" />
    </main>
  );
}

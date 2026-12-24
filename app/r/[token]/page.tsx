import type { Metadata } from 'next';
import { ScreenerForm } from '@/modules/recruitment/components/ScreenerForm';

/** Public application form. Never indexed. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Take part in research',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function ApplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-12">
      <ScreenerForm token={token} />
    </main>
  );
}

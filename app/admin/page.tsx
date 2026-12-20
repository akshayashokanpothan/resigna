import { OverviewView } from '@/modules/analytics/admin/OverviewView';
import { parseDays } from '@/modules/analytics/server/admin-data';

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { days } = await searchParams;
  return <OverviewView surface="app" days={parseDays(days)} />;
}

import { NextResponse, type NextRequest } from 'next/server';
import { billingProvider } from '@/modules/billing/providers';
import { billingContext } from '@/modules/billing/server/owner.server';

/** GET /api/workspaces/:id/billing/invoices: GST invoices for the workspace's subscription (owner, admin). */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const c = await billingContext(id);
  if ('error' in c) return c.error;
  if (c.role !== 'owner' && c.role !== 'admin') {
    return NextResponse.json({ error: 'Only owners and admins see invoices.' }, { status: 403 });
  }
  if (!c.subscriptionId) return NextResponse.json({ invoices: [] });
  try {
    return NextResponse.json({ invoices: await billingProvider().listInvoices(c.subscriptionId) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Could not load invoices.' },
      { status: 502 },
    );
  }
}

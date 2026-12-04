'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import type { BillingInterval, PaidPlanId, PlanId } from '../domain/plans';
import type { BillingInvoice, BillingStatus, BillingSummary } from '../types';

type Row = Record<string, unknown>;

/** The workspace's plan and usage, from the database (members can read it). */
export function useBillingSummary(workspaceId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.workspaces.billing(workspaceId ?? ''),
    enabled: !!workspaceId,
    queryFn: async (): Promise<BillingSummary> => {
      const { data, error } = await createBrowserSupabaseClient().rpc('workspace_billing_summary', {
        p_workspace_id: workspaceId,
      });
      if (error) throw new Error(error.message);
      const r = ((data ?? []) as Row[])[0]!;
      return {
        plan: r.plan as PlanId,
        effectivePlan: r.effective_plan as PlanId,
        status: r.status as BillingStatus,
        interval: (r.billing_interval as BillingInterval | null) ?? null,
        billableSeats: Number(r.billable_seats),
        paidSeats: r.paid_seats === null ? null : Number(r.paid_seats),
        trialEndsAt: (r.trial_ends_at as string | null) ?? null,
        trialUsed: Boolean(r.trial_used),
        currentPeriodEnd: (r.current_period_end as string | null) ?? null,
        graceEndsAt: (r.grace_ends_at as string | null) ?? null,
        cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
        activeProjects: Number(r.active_projects),
        people: Number(r.people),
      };
    },
  });
}

export function useInvoices(workspaceId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.workspaces.invoices(workspaceId ?? ''),
    enabled: !!workspaceId && enabled,
    retry: false,
    queryFn: async (): Promise<BillingInvoice[]> => {
      const res = await fetch(`/api/workspaces/${workspaceId}/billing/invoices`);
      const body = (await res.json().catch(() => ({}))) as {
        invoices?: BillingInvoice[];
        error?: string;
      };
      if (!res.ok) throw new Error(body.error ?? 'Could not load invoices.');
      return body.invoices ?? [];
    },
  });
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error ?? 'Request failed');
  return data;
}

const MESSAGES: Record<string, string> = {
  trial_used: 'This workspace has already used its free trial.',
  already_paid: 'This workspace already has a paid plan.',
  already_subscribed: 'This workspace already has a subscription. Use Change plan.',
  interval_change:
    'To switch between monthly and yearly, cancel at the end of the period and subscribe again.',
  no_subscription: 'There is no active subscription.',
};
const friendly = (m: string) => MESSAGES[m] ?? m;

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => {
    open(): void;
    on(event: string, cb: () => void): void;
  };
}

function loadCheckoutScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as unknown as RazorpayWindow).Razorpay) return resolve();
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Could not load the payment window. Check your connection.'));
    document.body.appendChild(script);
  });
}

export function useBillingActions(workspaceId: string | undefined, workspaceName: string) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.workspaces.billing(workspaceId ?? ''),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.workspaces.invoices(workspaceId ?? ''),
    });
  };
  /** The plan is changed by the gateway's webhook; check a few times until it lands. */
  const waitForWebhook = () => {
    refresh();
    for (const ms of [2000, 5000, 10000, 20000]) setTimeout(refresh, ms);
  };
  const onError = (e: Error) => toast.error(friendly(e.message), e);
  const base = `/api/workspaces/${workspaceId}/billing`;

  return {
    startTrial: useMutation({
      mutationFn: () => post(`${base}/trial`),
      onSuccess: () => {
        refresh();
        toast.success('Your 7-day Pro trial has started.');
      },
      onError,
    }),
    subscribe: useMutation({
      mutationFn: async (choice: { plan: PaidPlanId; interval: BillingInterval }) => {
        const session = await post<{ subscriptionId: string; publicKey: string }>(
          `${base}/checkout`,
          choice,
        );
        await loadCheckoutScript();
        const Razorpay = (window as unknown as RazorpayWindow).Razorpay!;
        const paid = await new Promise<RazorpaySuccess | null>((resolve) => {
          const rzp = new Razorpay({
            key: session.publicKey,
            subscription_id: session.subscriptionId,
            name: 'Resigna',
            description: `${workspaceName}: ${choice.plan === 'atlas' ? 'Atlas' : 'Pro'}`,
            theme: { color: '#6E5CF6' },
            handler: (response: RazorpaySuccess) => resolve(response),
            modal: { ondismiss: () => resolve(null) },
          });
          rzp.open();
        });
        // Tell the server right away, so the plan does not wait for the webhook.
        if (paid) {
          await post(`${base}/confirm`, {
            paymentId: paid.razorpay_payment_id,
            subscriptionId: paid.razorpay_subscription_id,
            signature: paid.razorpay_signature,
          }).catch(() => undefined); // the webhook is the backup
        }
      },
      onSuccess: waitForWebhook,
      onError,
    }),
    change: useMutation({
      mutationFn: (choice: { plan: PaidPlanId; interval: BillingInterval }) =>
        post<{ takesEffect?: 'now' | 'cycle_end' }>(`${base}/change`, choice),
      onSuccess: (result) => {
        waitForWebhook();
        toast.success(
          result.takesEffect === 'cycle_end'
            ? 'Plan change scheduled. Card subscriptions change at the next renewal.'
            : 'Plan change requested. It shows here in a moment.',
        );
      },
      onError,
    }),
    cancel: useMutation({
      mutationFn: () => post(`${base}/cancel`),
      onSuccess: () => {
        refresh();
        toast.success('Cancelled. You keep your plan until the end of the period.');
      },
      onError,
    }),
  };
}

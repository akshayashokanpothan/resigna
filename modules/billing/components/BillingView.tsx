'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Info } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import {
  FEATURE_ROWS,
  PLANS,
  PLAN_ORDER,
  TRIAL_DAYS,
  formatInr,
  periodPrice,
  planRank,
  yearlyPerMonth,
  type BillingInterval,
  type PaidPlanId,
  type PlanId,
} from '../domain/plans';
import { billingBanner, billingSummaryLine } from '../domain/state';
import type { BillingInvoice, BillingSummary } from '../types';

export interface BillingViewProps {
  summary: BillingSummary;
  /** Only the owner changes the plan; everyone else reads. */
  isOwner: boolean;
  canSeeInvoices: boolean;
  invoices: BillingInvoice[] | undefined;
  invoicesError?: boolean;
  /** Whether payments are switched on in this environment. */
  busy?: boolean;
  onStartTrial: () => void;
  onSubscribe: (choice: { plan: PaidPlanId; interval: BillingInterval }) => void;
  onChange: (choice: { plan: PaidPlanId; interval: BillingInterval }) => void;
  onCancel: () => void;
}

const STATUS_BADGE: Record<
  string,
  { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  trialing: { label: 'Trial', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  past_due: { label: 'Payment failed', tone: 'danger' },
  canceled: { label: 'Cancelled', tone: 'warning' },
};

const BANNER_STYLE = {
  info: 'border-info-subtle bg-info-subtle text-info-text',
  warning: 'border-warning-subtle bg-warning-subtle text-warning-text',
  danger: 'border-danger-subtle bg-danger-subtle text-danger-text',
} as const;

const dateText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';

/** Settings → Billing, as a pure view of the plan state (the container wires data and actions). */
export function BillingView(props: BillingViewProps) {
  const { summary: s, isOwner, busy } = props;
  const [interval, setInterval] = useState<BillingInterval>(s.interval ?? 'year');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const banner = billingBanner(s);
  const subscribed = (s.status === 'active' || s.status === 'past_due') && s.plan !== 'free';
  const badge = STATUS_BADGE[s.status];
  const effective = s.effectivePlan;
  const free = effective === 'free';
  const line = billingSummaryLine(s);

  return (
    <div className="flex flex-col gap-8">
      {banner && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-3 rounded-card border p-4',
            BANNER_STYLE[banner.tone],
          )}
        >
          {banner.tone === 'info' ? (
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <div>
            <p className="text-[13px] font-semibold">{banner.title}</p>
            <p className="mt-0.5 text-[13px] opacity-90">{banner.description}</p>
          </div>
        </div>
      )}

      <section
        aria-labelledby="current-plan"
        className="rounded-card border border-border bg-surface p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2
              id="current-plan"
              className="flex items-center gap-2 text-[15px] font-semibold text-fg"
            >
              {PLANS[effective].name} plan
              {badge && s.status !== 'none' && <Badge tone={badge.tone}>{badge.label}</Badge>}
            </h2>
            <p className="mt-1 text-[13px] text-fg-secondary">
              {line ?? (free ? PLANS.free.tagline : PLANS[effective].tagline)}
            </p>
          </div>
          {isOwner && (
            <div className="flex flex-wrap gap-2">
              {free && !s.trialUsed && (
                <Button variant="tertiary" onClick={props.onStartTrial} isLoading={busy}>
                  Start {TRIAL_DAYS}-day Pro trial
                </Button>
              )}
              {subscribed && !s.cancelAtPeriodEnd && (
                <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                  Cancel subscription
                </Button>
              )}
            </div>
          )}
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-border pt-4 max-sm:grid-cols-1">
          <Usage
            label="People"
            value={free ? `${s.people} of 3` : `${s.people}`}
            hint={free ? 'Open invitations count' : 'Viewers are free'}
          />
          <Usage
            label="Active projects"
            value={free ? `${s.activeProjects} of 3` : `${s.activeProjects}`}
            hint={free ? 'Archive one to free a place' : 'Unlimited'}
          />
          <Usage
            label="Paid seats"
            value={subscribed ? `${s.paidSeats ?? s.billableSeats}` : '0'}
            hint={subscribed ? 'Follows members, updated daily' : 'Viewers are never charged'}
          />
        </dl>
        {!isOwner && (
          <p className="mt-4 text-xs text-fg-secondary">
            Only the workspace owner changes the plan.
          </p>
        )}
      </section>

      <section aria-labelledby="plans-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="plans-heading" className="text-[15px] font-semibold text-fg">
            Plans
          </h2>
          <div
            role="group"
            aria-label="Billing period"
            className="inline-flex rounded-control border border-border p-0.5"
          >
            {(['month', 'year'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={interval === value}
                disabled={subscribed && s.interval !== null && s.interval !== value}
                onClick={() => setInterval(value)}
                className={cn(
                  'h-7 rounded-[5px] px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  interval === value
                    ? 'bg-accent text-on-accent'
                    : 'text-fg-secondary hover:text-fg',
                )}
              >
                {value === 'month' ? 'Monthly' : 'Yearly · 2 months free'}
              </button>
            ))}
          </div>
        </div>
        <p className="-mt-2 text-xs text-fg-secondary">
          Prices are per seat, in rupees, GST included. Viewers are always free.
        </p>

        <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-1">
          {PLAN_ORDER.map((id) => (
            <PlanCard
              key={id}
              id={id}
              interval={interval}
              current={effective === id && (id === 'free' || subscribed || s.status === 'trialing')}
              action={planAction({ id, effective, subscribed, isOwner, interval, s })}
              busy={busy}
              onSubscribe={props.onSubscribe}
              onChange={props.onChange}
              onStartTrial={props.onStartTrial}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="compare-heading" className="flex flex-col gap-3">
        <h2 id="compare-heading" className="text-[15px] font-semibold text-fg">
          Compare plans
        </h2>
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-border text-xs text-fg-secondary">
                <th scope="col" className="px-4 py-2.5 font-medium" />
                {PLAN_ORDER.map((id) => (
                  <th key={id} scope="col" className="px-4 py-2.5 font-semibold text-fg">
                    {PLANS[id].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURE_ROWS.map((row) => (
                <tr key={row.label} className="border-b border-border last:border-0">
                  <th scope="row" className="px-4 py-2.5 font-medium text-fg-secondary">
                    {row.label}
                  </th>
                  {PLAN_ORDER.map((id) => (
                    <td key={id} className="px-4 py-2.5 text-fg">
                      {row.values[id]}
                      {row.soon?.includes(id) && (
                        <span className="ml-2 align-middle">
                          <Badge>Coming soon</Badge>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {props.canSeeInvoices && subscribed && (
        <section aria-labelledby="invoices-heading" className="flex flex-col gap-3">
          <h2 id="invoices-heading" className="text-[15px] font-semibold text-fg">
            Invoices
          </h2>
          {props.invoicesError ? (
            <p className="text-[13px] text-fg-secondary">
              Could not load invoices. Try again in a moment.
            </p>
          ) : !props.invoices ? (
            <p className="text-[13px] text-fg-secondary">Loading invoices…</p>
          ) : props.invoices.length === 0 ? (
            <p className="text-[13px] text-fg-secondary">
              Your first GST invoice appears here after the first payment.
            </p>
          ) : (
            <ul
              role="list"
              className="divide-y divide-border rounded-card border border-border bg-surface"
            >
              {props.invoices.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-[13px]"
                >
                  <span className="text-fg">{dateText(inv.issuedAt)}</span>
                  <span className="text-fg-secondary">{formatInr(inv.amount)}</span>
                  <Badge tone={inv.status === 'paid' ? 'success' : 'neutral'}>{inv.status}</Badge>
                  {inv.url ? (
                    <a
                      href={inv.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent-text hover:underline"
                    >
                      View invoice
                    </a>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {confirmCancel && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-card border border-border bg-surface p-5 shadow-lg">
            <h3 id="cancel-title" className="text-[15px] font-semibold text-fg">
              Cancel {PLANS[s.plan].name}?
            </h3>
            <p className="mt-2 text-[13px] text-fg-secondary">
              You keep {PLANS[s.plan].name} until{' '}
              {dateText(s.currentPeriodEnd) || 'the end of the paid period'}. After that the
              workspace moves to Free: AI goes back to Resigna Basic and the Free limits apply.
              Nothing is deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
                Keep my plan
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmCancel(false);
                  props.onCancel();
                }}
              >
                Cancel subscription
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Usage({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div>
      <dt className="text-xs text-fg-secondary">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold text-fg">{value}</dd>
      <p className="text-xs text-fg-muted">{hint}</p>
    </div>
  );
}

type CardAction =
  | { kind: 'current' }
  | { kind: 'subscribe' }
  | { kind: 'change'; label: string }
  | { kind: 'none'; note: string };

function planAction(a: {
  id: PlanId;
  effective: PlanId;
  subscribed: boolean;
  isOwner: boolean;
  interval: BillingInterval;
  s: BillingSummary;
}): CardAction {
  const { id, effective, subscribed, isOwner, s } = a;
  if (id === 'free') {
    return effective === 'free'
      ? { kind: 'current' }
      : { kind: 'none', note: 'Cancel to move to Free' };
  }
  if (!isOwner) return { kind: 'none', note: effective === id ? '' : 'Ask the owner to upgrade' };
  if (subscribed) {
    if (s.plan === id) return { kind: 'current' };
    if (s.interval && s.interval !== a.interval)
      return { kind: 'none', note: 'Switch period after cancelling' };
    return {
      kind: 'change',
      label:
        planRank(id) > planRank(s.plan)
          ? `Upgrade to ${PLANS[id].name}`
          : `Switch to ${PLANS[id].name}`,
    };
  }
  return { kind: 'subscribe' };
}

function PlanCard(props: {
  id: PlanId;
  interval: BillingInterval;
  current: boolean;
  action: CardAction;
  busy?: boolean;
  onSubscribe: BillingViewProps['onSubscribe'];
  onChange: BillingViewProps['onChange'];
  onStartTrial: () => void;
}) {
  const { id, interval } = props;
  const plan = PLANS[id];
  const paid = id !== 'free';
  return (
    <div
      className={cn(
        'flex flex-col rounded-card border bg-surface p-5',
        props.current ? 'border-accent' : 'border-border',
      )}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-fg">{plan.name}</h3>
        {props.current && <Badge tone="accent">Current</Badge>}
      </div>
      <p className="mt-1 min-h-10 text-xs text-fg-secondary">{plan.tagline}</p>
      <p className="mt-4 text-2xl font-semibold tracking-tight text-fg">
        {paid ? formatInr(interval === 'year' ? yearlyPerMonth(id) : plan.monthlyPrice) : '₹0'}
        <span className="ml-1 text-xs font-normal text-fg-secondary">
          {paid ? 'per seat a month' : 'forever'}
        </span>
      </p>
      <p className="mt-0.5 min-h-4 text-xs text-fg-muted">
        {paid && interval === 'year'
          ? `${formatInr(periodPrice(id, 'year'))} billed yearly per seat`
          : ''}
      </p>
      <ul role="list" className="mt-4 flex flex-1 flex-col gap-2">
        {plan.highlights.map((h) => (
          <li key={h} className="flex items-start gap-2 text-[13px] text-fg">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
            {h}
          </li>
        ))}
      </ul>
      <div className="mt-5">
        {props.action.kind === 'current' ? (
          <Button variant="secondary" fullWidth disabled>
            Your plan
          </Button>
        ) : props.action.kind === 'subscribe' ? (
          <Button
            variant={id === 'pro' ? 'primary' : 'secondary'}
            fullWidth
            isLoading={props.busy}
            onClick={() => props.onSubscribe({ plan: id as PaidPlanId, interval })}
          >
            Subscribe to {plan.name}
          </Button>
        ) : props.action.kind === 'change' ? (
          <Button
            variant="secondary"
            fullWidth
            isLoading={props.busy}
            onClick={() => props.onChange({ plan: id as PaidPlanId, interval })}
          >
            {props.action.label}
          </Button>
        ) : (
          <p className="text-center text-xs text-fg-muted">{props.action.note}</p>
        )}
      </div>
    </div>
  );
}

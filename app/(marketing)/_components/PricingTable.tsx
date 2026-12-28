'use client';

import { useState } from 'react';
import { Check } from '@/shared/icons';
import { MARKETING_PLANS } from '@/config/marketing';
import { APP_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';
import { Spotlight } from './Spotlight';

/** Yearly billing is two months free: the per-month price is the yearly total divided by 12. */
const YEARLY_MONTHLY: Record<string, string> = { pro: '₹666', atlas: '₹1,249' };

export function PricingTable() {
  const signUp = new URL(ROUTES.signup, APP_URL).href;
  const [yearly, setYearly] = useState(false);
  return (
    <div>
      <div
        role="group"
        aria-label="Billing period"
        className="mb-6 inline-flex rounded-pill border border-border bg-surface p-1 text-sm"
      >
        {[
          { id: false, label: 'Monthly' },
          { id: true, label: 'Yearly · 2 months free' },
        ].map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={yearly === o.id}
            onClick={() => setYearly(o.id)}
            className={cn(
              'focus-ring rounded-pill px-4 py-1.5 transition-colors',
              yearly === o.id ? 'bg-accent text-on-accent' : 'text-fg-secondary hover:text-fg',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {MARKETING_PLANS.map((plan) => {
          const price = yearly && YEARLY_MONTHLY[plan.id] ? YEARLY_MONTHLY[plan.id] : plan.price;
          return (
            <Spotlight
              key={plan.id}
              className={cn(
                'flex flex-col rounded-card border p-7',
                plan.highlight ? 'border-accent bg-accent-subtle' : 'border-border bg-surface',
              )}
            >
              <p className="text-sm font-medium">{plan.name}</p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.03em]">{price}</p>
              <p className="mt-1 text-sm text-fg-secondary">{plan.unit}</p>
              {plan.yearly ? (
                <p
                  className={cn('mt-1 text-xs', yearly ? 'text-accent-text' : 'text-fg-secondary')}
                >
                  {plan.yearly}
                </p>
              ) : null}
              <p className="mt-5 text-sm leading-6 text-fg-secondary">{plan.blurb}</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-fg-secondary">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-text" />
                    {f}
                  </li>
                ))}
              </ul>
              <a
                href={signUp}
                className={cn(
                  buttonVariants({ variant: plan.highlight ? 'primary' : 'secondary' }),
                  'mt-7 w-full',
                )}
              >
                {plan.cta}
              </a>
            </Spotlight>
          );
        })}
      </div>
    </div>
  );
}

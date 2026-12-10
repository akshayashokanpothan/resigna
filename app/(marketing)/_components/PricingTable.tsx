import { Check } from 'lucide-react';
import { MARKETING_PLANS } from '@/config/marketing';
import { APP_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { cn } from '@/shared/utils/cn';

export function PricingTable() {
  const signUp = new URL(ROUTES.signup, APP_URL).href;
  return (
    <div className="grid overflow-hidden rounded-card border border-border md:grid-cols-3">
      {MARKETING_PLANS.map((plan) => (
        <div
          key={plan.id}
          className={cn(
            'flex flex-col border-b border-border p-7 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0',
            plan.highlight ? 'bg-accent-subtle' : 'bg-surface',
          )}
        >
          <p className="text-sm font-medium">{plan.name}</p>
          <p className="mt-3 text-4xl font-semibold tracking-[-0.03em]">{plan.price}</p>
          <p className="mt-1 text-sm text-fg-secondary">{plan.unit}</p>
          {plan.yearly ? <p className="mt-1 text-xs text-fg-secondary">{plan.yearly}</p> : null}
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
        </div>
      ))}
    </div>
  );
}

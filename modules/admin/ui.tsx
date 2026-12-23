import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { cn } from '@/shared/utils/cn';

/** Small pieces shared by the platform admin pages. */

export const inputClass =
  'h-8 rounded-control border border-border-strong bg-transparent px-2 text-[13px] text-fg placeholder:text-fg-muted focus-ring';

export function Flash({ done, error }: { done?: string; error?: string }) {
  if (!done && !error) return null;
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={cn(
        'rounded-control border px-3 py-2 text-[13px]',
        error
          ? 'border-transparent bg-danger-subtle text-danger-text'
          : 'border-transparent bg-success-subtle text-success-text',
      )}
    >
      {error ?? done}
    </p>
  );
}

export function Pills<T extends string>({
  label,
  items,
  active,
  href,
}: {
  label: string;
  items: { id: T; label: string }[];
  active: T;
  href: (id: T) => string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1">
      {items.map((i) => (
        <Link
          key={i.id}
          href={href(i.id)}
          aria-current={i.id === active ? 'true' : undefined}
          className={cn(
            'rounded-pill px-2.5 py-1 text-xs focus-ring',
            i.id === active
              ? 'bg-layer-selected font-medium text-fg'
              : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const usd = (n: number) => `$${n.toFixed(n >= 100 ? 0 : 2)}`;

export function ago(iso: string | null): string {
  if (!iso) return 'Never';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

export const withinDays = (iso: string, days: number) =>
  Date.now() - new Date(iso).getTime() < days * 86400000;

export const shortDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '–';

export function PlanBadge({ plan }: { plan: string }) {
  return (
    <Badge tone={plan === 'free' ? 'neutral' : 'accent'}>
      {plan === 'free' ? 'Free' : plan === 'pro' ? 'Pro' : 'Atlas'}
    </Badge>
  );
}

export function StatusBadge({ status, locked }: { status: string; locked?: boolean }) {
  if (locked) return <Badge tone="danger">Locked</Badge>;
  const tone =
    status === 'active'
      ? 'success'
      : status === 'trialing'
        ? 'info'
        : status === 'past_due'
          ? 'warning'
          : status === 'canceled'
            ? 'danger'
            : 'neutral';
  const label =
    status === 'none'
      ? 'No plan'
      : status === 'past_due'
        ? 'Past due'
        : (status[0]?.toUpperCase() ?? '') + status.slice(1);
  return <Badge tone={tone}>{label}</Badge>;
}

/** Every admin change asks for a reason; it is saved in the audit log. */
export function ReasonInput() {
  return (
    <input
      name="reason"
      required
      minLength={3}
      maxLength={200}
      placeholder="Reason (saved in the audit log)"
      className={cn(inputClass, 'min-w-56 flex-1')}
    />
  );
}

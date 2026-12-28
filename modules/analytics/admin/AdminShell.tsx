'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Bell,
  Megaphone,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  BarChart3,
  Building2,
  CreditCard,
  Filter,
  FileText,
  Globe,
  LifeBuoy,
  MousePointerClick,
  ScrollText,
  Sparkles,
  UserCog,
  Users,
  type LucideIcon,
} from '@/shared/icons';
import { env } from '@/config/env';
import { LogoSymbol } from '@/shared/components/Logo';
import { ThemeSync } from '@/shared/theme/ThemeSync';
import { cn } from '@/shared/utils/cn';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
const NAV_GROUPS: { title: string | null; items: NavItem[] }[] = [
  {
    title: 'Platform',
    items: [
      { href: '/admin/alerts', label: 'Alerts', icon: Bell },
      { href: '/admin/customers', label: 'Customers', icon: Building2 },
      { href: '/admin/billing', label: 'Billing', icon: CreditCard },
      { href: '/admin/ai', label: 'AI usage', icon: Sparkles },
      { href: '/admin/support', label: 'Support', icon: LifeBuoy },
      { href: '/admin/accounts', label: 'Accounts', icon: UserCog },
      { href: '/admin/system', label: 'System health', icon: Activity },
      { href: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      { href: '/admin/controls', label: 'Controls', icon: SlidersHorizontal },
      { href: '/admin/compliance', label: 'Compliance', icon: Scale },
      { href: '/admin/team', label: 'Admin team', icon: ShieldCheck },
      { href: '/admin/audit', label: 'Audit log', icon: ScrollText },
    ],
  },
  {
    title: 'Analytics',
    items: [
      { href: '/admin', label: 'Overview', icon: BarChart3 },
      { href: '/admin/pages', label: 'Pages', icon: FileText },
      { href: '/admin/heatmaps', label: 'Heatmaps', icon: MousePointerClick },
      { href: '/admin/users', label: 'Users', icon: Users },
      { href: '/admin/funnels', label: 'Pages & funnels', icon: Filter },
      { href: '/admin/website', label: 'Website', icon: Globe },
    ],
  },
];

/** Admin chrome: same sidebar and floating panel as the app, with admin sections. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas">
      <ThemeSync />
      <aside className="flex w-[228px] shrink-0 flex-col gap-0.5 px-2 py-3 max-md:hidden">
        <div className="flex items-center gap-2 px-2 pb-4">
          <LogoSymbol size={22} />
          <span className="text-[13px] font-semibold text-fg">Resigna Admin</span>
        </div>
        <nav aria-label="Admin" className="flex flex-col gap-0.5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-0.5 pb-2">
              {group.title && (
                <p className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-fg-muted">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const active =
                  item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-7 items-center gap-2 rounded-sm px-2 text-[13px] focus-ring',
                      'transition-colors duration-fast ease-standard',
                      active
                        ? 'bg-layer-selected font-medium text-fg'
                        : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                    )}
                  >
                    <item.icon size={15} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <Link
          href={`${env.NEXT_PUBLIC_APP_URL}/overview`}
          target="_blank"
          rel="noopener"
          className="mt-3 flex h-7 items-center gap-2 rounded-sm px-2 text-[13px] text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to app
        </Link>
        <div className="mt-auto rounded-card border border-border p-3 type-caption text-fg-secondary">
          <p className="mb-0.5 font-medium text-success-text">Production (GA) only</p>
          Beta and local builds are never tracked.
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 py-2 pr-2 max-md:pl-2">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

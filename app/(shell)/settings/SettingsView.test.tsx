import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { useSidebarStore } from '@/stores/sidebar.store';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('tab=preferences'),
}));
vi.mock('@/modules/ai', () => ({ AISettingsPanel: () => null }));
vi.mock('@/modules/integrations', () => ({ IntegrationsSettings: () => null }));
vi.mock('@/modules/billing', () => ({ BillingSettings: () => null, UsageSettings: () => null }));
vi.mock('@/modules/feedback', () => ({ IssueReportsSettings: () => null }));
vi.mock('@/modules/workspace', () => ({ TeamSettings: () => null }));
vi.mock('@/modules/onboarding', () => ({ HowToUse: () => null }));
vi.mock('./AgentSettings', () => ({ AgentSettings: () => null }));
vi.mock('./AppearanceSettings', () => ({ AppearanceSettings: () => null }));
vi.mock('./ProfileSettings', () => ({ ProfileSettings: () => null }));

const { SettingsView } = await import('./SettingsView');

describe('SettingsView section tabs', () => {
  beforeEach(() => useSidebarStore.setState({ isCollapsed: true }));

  it('names every section, including AI, when the sidebar shows icons only', () => {
    render(<SettingsView />);
    const tabs = screen.getByRole('navigation', { name: 'Jump to a section' });
    expect(within(tabs).getByRole('link', { name: 'AI' })).toHaveAttribute(
      'href',
      '/settings?tab=ai',
    );
    expect(within(tabs).getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(tabs.className).not.toContain('sm:hidden');
  });

  it('is only for small screens while the sidebar is expanded', () => {
    useSidebarStore.setState({ isCollapsed: false });
    render(<SettingsView />);
    expect(screen.getByRole('navigation', { name: 'Jump to a section' }).className).toContain(
      'sm:hidden',
    );
  });
});

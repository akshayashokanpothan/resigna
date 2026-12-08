import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { latestRelease } from '@/config/whats-new';
import { useAppearanceStore } from '@/stores/appearance.store';
import { useSidebarStore } from '@/stores/sidebar.store';
import { useWhatsNewStore } from '@/stores/whats-new.store';
import { AppearanceSettings } from './AppearanceSettings';

const setTheme = vi.fn();
const updateUser = vi.fn().mockResolvedValue({});
let currentTheme = 'dark';

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: currentTheme, resolvedTheme: currentTheme, setTheme }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({ auth: { updateUser } }),
}));

describe('AppearanceSettings', () => {
  beforeEach(() => {
    useAppearanceStore.setState({ layout: 'full' });
    useSidebarStore.setState({ isCollapsed: false });
    useWhatsNewStore.setState({ seenId: null });
    currentTheme = 'dark';
    setTheme.mockClear();
    updateUser.mockClear();
  });

  it('offers Light, Dark and System, with the current theme selected', () => {
    currentTheme = 'system';
    render(<AppearanceSettings />);
    expect(screen.getByRole('radio', { name: /^Light/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /^Dark/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /^System/ })).toBeChecked();
  });

  it('applies the chosen theme and saves it to the account', async () => {
    render(<AppearanceSettings />);
    await userEvent.click(screen.getByRole('radio', { name: /^Light/ }));
    expect(setTheme).toHaveBeenCalledWith('light');
    expect(updateUser).toHaveBeenCalledWith({ data: { theme: 'light' } });
  });

  it('starts on Default and switches to Compact', async () => {
    render(<AppearanceSettings />);
    expect(screen.getByRole('radio', { name: /Default/ })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: /Compact/ }));
    expect(screen.getByRole('radio', { name: /Compact/ })).toBeChecked();
    expect(useAppearanceStore.getState().layout).toBe('compact');
    expect(screen.getByRole('link', { name: /Explore how we built Resigna/ })).toHaveAttribute(
      'href',
      '/design-system',
    );
  });

  it('collapses the sidebar and hides what’s new', async () => {
    render(<AppearanceSettings />);
    await userEvent.click(screen.getByRole('switch', { name: 'Collapse the sidebar' }));
    expect(useSidebarStore.getState().isCollapsed).toBe(true);

    await userEvent.click(screen.getByRole('switch', { name: "Show what's new in the sidebar" }));
    expect(useWhatsNewStore.getState().seenId).toBe(latestRelease!.id);
  });
});

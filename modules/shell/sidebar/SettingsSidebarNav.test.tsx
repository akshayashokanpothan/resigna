import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSidebarStore } from '@/stores/sidebar.store';

const mutate = vi.fn();
const info = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('tab=preferences'),
}));
vi.mock('@/modules/auth', () => ({
  useCurrentUser: () => ({ user: { id: 'u1' } }),
  useSignOut: () => ({ mutate, isPending: false }),
}));
vi.mock('@/shared/utils/toast', () => ({ toast: { info: (m: string) => info(m) } }));

const { SettingsSidebarNav } = await import('./SettingsSidebarNav');

describe('SettingsSidebarNav account group', () => {
  beforeEach(() => {
    mutate.mockClear();
    info.mockClear();
    useSidebarStore.setState({ isCollapsed: false });
  });

  it('logs out from the Account group', async () => {
    render(<SettingsSidebarNav />);
    expect(screen.getByText('Account')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Log out' }));
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('says switching accounts is coming soon', async () => {
    render(<SettingsSidebarNav />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Switch account' }));
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/coming soon/i));
    expect(mutate).not.toHaveBeenCalled();
  });
});

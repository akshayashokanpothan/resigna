import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAppearanceStore } from '@/stores/appearance.store';
import { AppearanceSettings } from './AppearanceSettings';

describe('AppearanceSettings', () => {
  beforeEach(() => useAppearanceStore.setState({ layout: 'full' }));

  it('starts on Default and switches to Compact', async () => {
    render(<AppearanceSettings />);
    expect(screen.getByRole('radio', { name: /Default/ })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: /Compact/ }));
    expect(screen.getByRole('radio', { name: /Compact/ })).toBeChecked();
    expect(useAppearanceStore.getState().layout).toBe('compact');
  });

  it('picks a layout when its preview is clicked', async () => {
    const { container } = render(<AppearanceSettings />);
    const previews = container.querySelectorAll('[aria-hidden="true"].h-20');
    await userEvent.click(previews[1]!);
    expect(useAppearanceStore.getState().layout).toBe('compact');
  });
});

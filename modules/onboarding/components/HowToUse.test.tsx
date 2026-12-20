import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/modules/workspace', () => ({ useFirstWorkspace: () => ({ workspace: { id: 'w1' } }) }));

const { HowToUse } = await import('./HowToUse');

describe('HowToUse', () => {
  it('filters guides as you type and opens one', async () => {
    const user = userEvent.setup();
    render(<HowToUse />);
    expect(screen.getByRole('button', { name: /Themes and patterns/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search guides'), 'csv');
    expect(screen.queryByRole('button', { name: /Themes and patterns/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Add sources/ }));
    expect(screen.getByRole('link', { name: 'Take me there' })).toHaveAttribute(
      'href',
      '/projects',
    );
  });

  it('filters by stage and says when nothing matches', async () => {
    const user = userEvent.setup();
    render(<HowToUse />);
    await user.click(screen.getByRole('button', { name: 'Act' }));
    expect(screen.queryByRole('button', { name: /Add sources/ })).toBeNull();
    await user.type(screen.getByLabelText('Search guides'), 'zzzz');
    expect(screen.getByText('No guide matches that')).toBeInTheDocument();
  });
});

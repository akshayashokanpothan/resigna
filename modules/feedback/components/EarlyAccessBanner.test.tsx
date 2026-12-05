import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useFeedbackStore } from '@/stores/feedback.store';
import { EarlyAccessBanner } from './EarlyAccessBanner';

describe('EarlyAccessBanner', () => {
  beforeEach(() => useFeedbackStore.setState({ bannerClosedVersion: 0, dialogOpen: false }));

  it('says Resigna is in early access and opens the report dialog', async () => {
    const user = userEvent.setup();
    render(<EarlyAccessBanner />);
    expect(screen.getByRole('note', { name: 'Early access notice' })).toHaveTextContent(
      'early access',
    );
    await user.click(screen.getByRole('button', { name: 'Report it' }));
    expect(useFeedbackStore.getState().dialogOpen).toBe(true);
  });

  it('can be closed', async () => {
    const user = userEvent.setup();
    render(<EarlyAccessBanner />);
    await user.click(screen.getByRole('button', { name: 'Close early access notice' }));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});

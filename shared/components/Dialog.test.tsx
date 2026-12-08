import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog } from './Dialog';

describe('Dialog', () => {
  it('renders nothing when closed', () => {
    render(
      <Dialog open={false} onClose={() => {}} title="New project">
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders an accessible dialog with title and description', () => {
    render(
      <Dialog open onClose={() => {}} title="New project" description="Start a study">
        <input aria-label="Name" />
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'New project' });
    expect(dialog).toHaveAccessibleDescription('Start a study');
  });

  it('closes on Escape and on the close button', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Dialog open onClose={onClose} title="New project">
        <input aria-label="Name" />
      </Dialog>,
    );
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('moves focus into the dialog when it opens', () => {
    render(
      <Dialog open onClose={() => {}} title="New project">
        <input aria-label="Name" />
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('keeps focus in a field while the caller re-renders with a new onClose', async () => {
    function Host() {
      const [text, setText] = useState('');
      return (
        // A new onClose on every render, like a typical caller.
        <Dialog open onClose={() => setText('')} title="Delete project">
          <input aria-label="Confirm" value={text} onChange={(e) => setText(e.target.value)} />
        </Dialog>
      );
    }
    const user = userEvent.setup();
    render(<Host />);
    const input = screen.getByLabelText('Confirm');
    await user.click(input);
    await user.keyboard('Del');
    expect(input).toHaveValue('Del');
    expect(input).toHaveFocus();
  });

  it('closes only the dialog on top when one is opened from another', async () => {
    const closeOuter = vi.fn();
    const closeInner = vi.fn();
    const user = userEvent.setup();
    function Both() {
      const [inner, setInner] = useState(false);
      return (
        <Dialog open onClose={closeOuter} title="Add source">
          <button onClick={() => setInner(true)}>Add a participant</button>
          <Dialog open={inner} onClose={closeInner} title="Add participant">
            <input aria-label="Label" />
          </Dialog>
        </Dialog>
      );
    }
    render(<Both />);
    await user.click(screen.getByRole('button', { name: 'Add a participant' }));
    await user.keyboard('{Escape}');
    expect(closeInner).toHaveBeenCalledTimes(1);
    expect(closeOuter).not.toHaveBeenCalled();
  });
});

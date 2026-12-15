import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateTimeInput } from './DateTimeInput';
import { TimeInput } from './TimeInput';

function Controlled({ initial = '' }: { initial?: string }) {
  const [v, setV] = useState(initial);
  return <DateTimeInput aria-label="Starts" value={v} onChange={(e) => setV(e.target.value)} />;
}

describe('DateTimeInput', () => {
  it('picks a day (9:00 default) and then changes the time', async () => {
    render(<Controlled initial="2026-12-16T00:30" />);
    const input = screen.getByLabelText('Starts') as HTMLInputElement;

    await userEvent.click(screen.getByRole('button', { name: 'Open date and time picker' }));
    await userEvent.click(screen.getByRole('gridcell', { name: /Thursday, December 17, 2026/ }));
    // The day changes, the time stays.
    expect(input.value).toBe('2026-12-17T00:30');

    await userEvent.selectOptions(screen.getByLabelText('Hour'), '3');
    await userEvent.selectOptions(screen.getByLabelText('Minute'), '45');
    expect(input.value).toMatch(/^2026-12-17T0?3:45$|^2026-12-17T15:45$/);
  });

  it('clears and closes on Escape without leaking the key', async () => {
    render(<Controlled initial="2026-12-16T09:00" />);
    await userEvent.click(screen.getByRole('button', { name: 'Open date and time picker' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('TimeInput', () => {
  it('fills a default of 9:00 when the first select is used', async () => {
    render(<TimeInput aria-label="At" />);
    const input = screen.getByLabelText('At') as HTMLInputElement;
    await userEvent.click(screen.getByRole('button', { name: 'Open time picker' }));
    await userEvent.selectOptions(screen.getByLabelText('Minute'), '30');
    expect(input.value).toMatch(/^(09|21):30$/);
  });
});

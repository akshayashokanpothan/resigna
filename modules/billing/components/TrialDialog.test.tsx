import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TrialDialog } from './TrialDialog';

vi.mock('@/lib/supabase/client', () => ({ createBrowserSupabaseClient: () => ({}) }));

function setup() {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TrialDialog open onClose={onClose} workspaceId="ws-1" workspaceName="Lab" />
    </QueryClientProvider>,
  );
  return { onClose };
}

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe('TrialDialog', () => {
  it('emails a code, then starts the trial when the code is right', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => reply(200, { sentTo: 'a@b.co' }))
      .mockImplementationOnce(() => reply(200, { trialEndsAt: '2026-12-16T00:00:00Z' }));
    vi.stubGlobal('fetch', fetchMock);
    const { onClose } = setup();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /email me a code/i }));
    expect(await screen.findByText(/sent to a@b\.co/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/workspaces/ws-1/billing/trial/code');

    await user.type(screen.getByLabelText(/code from your email/i), '123456');
    await user.click(screen.getByRole('button', { name: /start my trial/i }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ code: '123456' });
  });

  it('shows a plain message for a wrong code and stays open', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementationOnce(() => reply(200, { sentTo: 'a@b.co' }))
        .mockImplementationOnce(() => reply(422, { error: 'wrong_code' })),
    );
    const { onClose } = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /email me a code/i }));
    await user.type(await screen.findByLabelText(/code from your email/i), '000000');
    await user.click(screen.getByRole('button', { name: /start my trial/i }));
    expect(await screen.findByText(/not right or has expired/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

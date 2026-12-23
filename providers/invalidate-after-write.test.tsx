import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { invalidateAfterWrite } from './invalidate-after-write';

function Count({ id, queryKey }: { id: string; queryKey: string[] }) {
  const { data } = useQuery({ queryKey, queryFn: () => server.n, staleTime: 5 * 60_000 });
  return <p data-testid={id}>{data ?? '…'}</p>;
}
const server = { n: 1 };

describe('invalidateAfterWrite', () => {
  it('refreshes an open summary screen and marks other cached data out of date', async () => {
    server.n = 1;
    const client = new QueryClient();
    client.setQueryData(['projects', 'w1'], ['cached']);
    render(
      <QueryClientProvider client={client}>
        <Count id="overview" queryKey={['research', 'overview', 'w1']} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('overview').textContent).toBe('1'));

    // A write happens somewhere else: the data on the server changes.
    server.n = 2;
    // Before the fix nothing refreshed the 5-minute cached summary: it kept showing 1.
    act(() => invalidateAfterWrite(client));
    await waitFor(() => expect(screen.getByTestId('overview').textContent).toBe('2'));

    expect(client.getQueryState(['projects', 'w1'])?.isInvalidated).toBe(true);
  });
});

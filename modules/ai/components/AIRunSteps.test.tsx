import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { averageDuration, recordDuration, useAIRunStore } from '../hooks/use-ai-run';
import { AIRunSteps, formatWait } from './AIRunSteps';

describe('AI wait time', () => {
  beforeEach(() => {
    localStorage.clear();
    useAIRunStore.setState({ runs: {} });
  });

  it('averages the last five runs of the same kind', () => {
    expect(averageDuration('Finding evidence')).toBeUndefined();
    for (const ms of [100_000, 20_000, 20_000, 20_000, 20_000, 20_000]) {
      recordDuration('Finding evidence', ms);
    }
    // The 100 s run has dropped out of the last five.
    expect(averageDuration('Finding evidence')).toBe(20_000);
    expect(averageDuration('Looking for patterns')).toBeUndefined();
  });

  it('formats short and long waits', () => {
    expect(formatWait(18_400)).toBe('18 s');
    expect(formatWait(100_000)).toBe('1 min 40 s');
    expect(formatWait(120_000)).toBe('2 min');
  });

  it('shows time so far and the usual time while a run works', () => {
    useAIRunStore.getState().set('source:1', {
      id: 'r1',
      title: 'Finding evidence',
      status: 'running',
      steps: [],
      startedAt: Date.now() - 12_000,
      estimateMs: 25_000,
    });
    render(<AIRunSteps runKey="source:1" />);
    expect(screen.getByText(/12 s/)).toBeInTheDocument();
    expect(screen.getByText(/usually about 25 s/)).toBeInTheDocument();
  });

  it('says when a run is taking longer than usual', () => {
    useAIRunStore.getState().set('source:1', {
      id: 'r1',
      title: 'Finding evidence',
      status: 'running',
      steps: [],
      startedAt: Date.now() - 60_000,
      estimateMs: 20_000,
    });
    render(<AIRunSteps runKey="source:1" />);
    expect(screen.getByText(/longer than usual \(20 s\)/)).toBeInTheDocument();
  });

  it('loops the loading logo while a run works and shows the still mark after', () => {
    const run = { id: 'r1', title: 'Finding evidence', steps: [] };
    useAIRunStore.getState().set('source:1', { ...run, status: 'running' });
    const { container, rerender } = render(<AIRunSteps runKey="source:1" />);
    expect(container.querySelector('header [data-loader="signal-trace"]')).not.toBeNull();
    useAIRunStore.getState().set('source:1', { ...run, status: 'done' });
    rerender(<AIRunSteps runKey="source:1" />);
    expect(container.querySelector('header [data-loader="signal-trace"]')).toBeNull();
    expect(container.querySelector('header [data-animated="false"]')).not.toBeNull();
  });
});

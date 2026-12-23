import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PlanList, ReviewBar, RunMeter, RunStatus, RunSteps } from './Run';

describe('Run pieces', () => {
  it('says the state of a run in words', () => {
    render(<RunStatus state="waiting" />);
    expect(screen.getByText('Waiting for you')).toBeInTheDocument();
  });

  it('marks the current step and says each state to screen readers', () => {
    render(
      <RunSteps
        currentId="b"
        steps={[
          { id: 'a', title: 'Read interviews', state: 'done', detail: '16 quotes', by: 'Motif' },
          { id: 'b', title: 'You review', state: 'waiting', person: true },
          { id: 'c', title: 'Draft the page', state: 'todo' },
        ]}
      />,
    );
    const [done, current, todo] = screen.getAllByRole('listitem');
    expect(within(done!).getByText('Done')).toBeInTheDocument();
    expect(done).toHaveTextContent('16 quotes');
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(within(current!).getByText('Waiting for you')).toBeInTheDocument();
    expect(todo).not.toHaveAttribute('aria-current');
  });

  it('shows in the plan where it waits for a person instead of an engine', () => {
    render(
      <PlanList
        items={[
          { id: 'a', title: 'Read', by: 'Resigna Basic', note: '2 to read' },
          { id: 'b', title: 'You review', by: 'You', person: true },
        ]}
      />,
    );
    expect(screen.getByText('Resigna Basic')).toBeInTheDocument();
    expect(screen.getByText('Waits for you')).toBeInTheDocument();
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });

  it('announces what is ticked', () => {
    render(<ReviewBar summary="3 of 4 selected">{null}</ReviewBar>);
    expect(screen.getByRole('status')).toHaveTextContent('3 of 4 selected');
  });

  it('never reports more than its limit', () => {
    render(<RunMeter label="Spent" value={0.7} max={0.6} text="$0.70 of $0.60" />);
    const bar = screen.getByRole('progressbar', { name: 'Spent' });
    expect(bar).toHaveAttribute('aria-valuenow', '0.6');
    expect(bar).toHaveAttribute('aria-valuetext', '$0.70 of $0.60');
  });
});

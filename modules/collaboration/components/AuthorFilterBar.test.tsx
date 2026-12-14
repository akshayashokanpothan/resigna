import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthorFilterStore } from '@/stores/author-filter.store';
import type { ProjectPerson } from '../types/collaboration.types';

const person = (userId: string, name: string): ProjectPerson => ({
  userId,
  name,
  email: null,
  kind: 'member',
  role: 'member',
});
let people: ProjectPerson[] = [];
vi.mock('../hooks/use-collaboration', () => ({
  useProjectPeople: () => ({ people, me: 'a' }),
}));

import { AuthorFilterBar } from './AuthorFilterBar';

const items = [
  { createdBy: 'a', origin: 'human' },
  { createdBy: 'a', origin: 'human' },
  { createdBy: 'b', origin: 'human' },
  { createdBy: 'b', origin: 'ai' },
];

describe('AuthorFilterBar', () => {
  beforeEach(() => {
    useAuthorFilterStore.setState({ byProject: {} });
    people = [person('a', 'Asha Owner'), person('b', 'Ben Member')];
  });

  it('shows nothing when one person works in the project', () => {
    people = [person('a', 'Asha Owner')];
    const { container } = render(<AuthorFilterBar projectId="p1" items={items} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists everyone, me, each person and the AI, with counts', () => {
    render(<AuthorFilterBar projectId="p1" items={items} />);
    expect(screen.getByRole('button', { name: /Everyone\s*4/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /Just me\s*2/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ben Member\s*2/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /AI suggestions\s*1/ })).toBeInTheDocument();
  });

  it('remembers the choice per project', () => {
    render(<AuthorFilterBar projectId="p1" items={items} />);
    fireEvent.click(screen.getByRole('button', { name: /Ben Member/ }));
    expect(useAuthorFilterStore.getState().byProject['p1']).toBe('b');
    expect(screen.getByRole('button', { name: /Ben Member/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

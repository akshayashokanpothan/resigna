'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { Tag as Chip } from '@/shared/components/Badge';
import { Input } from '@/shared/components/Input';
import { useTagActions, useTags } from '../hooks/use-knowledge';
import type { Tag } from '../types/knowledge.types';

type Target = { evidenceId: string } | { observationId: string };

interface TagPickerProps {
  projectId: string;
  target: Target;
  tags: Tag[];
  readOnly?: boolean;
}

/** The tags on one piece of evidence or observation: remove any, add an existing or new one. */
export function TagPicker({ projectId, target, tags, readOnly = false }: TagPickerProps) {
  const { user } = useCurrentUser();
  const allTags = useTags(projectId);
  const { create, assign, unassign } = useTagActions(projectId);
  const [isAdding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const listId = useId();

  const add = async () => {
    const value = name.trim();
    if (!value || !user) return;
    const existing = allTags.data?.find((t) => t.name.toLowerCase() === value.toLowerCase());
    const tag =
      existing ??
      (await create.mutateAsync({ createdBy: user.id, name: value, category: 'custom' }));
    await assign.mutateAsync({ tagId: tag.id, createdBy: user.id, target });
    setName('');
    setAdding(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <Chip
          key={tag.id}
          className="h-6 px-2"
          onRemove={readOnly ? undefined : () => unassign.mutate({ tagId: tag.id, target })}
        >
          {tag.name}
        </Chip>
      ))}
      {!readOnly &&
        (isAdding ? (
          <form
            className="flex items-center"
            onSubmit={(e) => {
              e.preventDefault();
              void add().catch(() => undefined);
            }}
          >
            <Input
              autoFocus
              aria-label="Tag name"
              list={listId}
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => !name && setAdding(false)}
              onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
              placeholder="Tag name, Enter to add"
              className="h-6 w-44 text-xs"
            />
            <datalist id={listId}>
              {allTags.data
                ?.filter((t) => !tags.some((x) => x.id === t.id))
                .map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
            </datalist>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex h-6 items-center gap-1 rounded-pill border border-dashed border-border px-2 text-xs text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
          >
            <Plus size={12} aria-hidden="true" />
            Tag
          </button>
        ))}
    </div>
  );
}

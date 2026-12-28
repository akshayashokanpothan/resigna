'use client';

import { useState } from 'react';
import { Plus } from '@/shared/icons';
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

  const add = async (picked?: string) => {
    const value = (picked ?? name).trim();
    if (!value || !user) return;
    const existing = allTags.data?.find((t) => t.name.toLowerCase() === value.toLowerCase());
    const tag =
      existing ??
      (await create.mutateAsync({ createdBy: user.id, name: value, category: 'custom' }));
    await assign.mutateAsync({ tagId: tag.id, createdBy: user.id, target });
    setName('');
    setAdding(false);
  };

  // Existing tags that match what is typed and are not already on this item.
  const typed = name.trim().toLowerCase();
  const suggestions = (allTags.data ?? [])
    .filter((t) => !tags.some((x) => x.id === t.id) && t.name.toLowerCase().includes(typed))
    .slice(0, 8);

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
            className="relative flex items-center"
            onSubmit={(e) => {
              e.preventDefault();
              void add().catch(() => undefined);
            }}
          >
            <Input
              autoFocus
              aria-label="Tag name"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => !name && setAdding(false)}
              onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
              placeholder="Tag name, Enter to add"
              className="h-6 w-44 text-xs"
            />
            {suggestions.length > 0 && (
              <ul
                aria-label="Existing tags"
                className="absolute left-0 top-full z-30 mt-1 max-h-48 min-w-44 overflow-y-auto rounded-control border border-border bg-surface-raised p-1 shadow-overlay"
              >
                {suggestions.map((t) => (
                  <li key={t.id}>
                    {/* mousedown keeps the input from blurring (and closing) before the pick. */}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => void add(t.name).catch(() => undefined)}
                      className="flex h-7 w-full items-center rounded-sm px-2 text-left text-xs text-fg hover:bg-layer-hover focus-ring"
                    >
                      {t.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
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

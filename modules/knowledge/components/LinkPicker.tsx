'use client';

import { Checkbox } from '@/shared/components/Choice';

/**
 * A checkbox list for linking an opportunity or decision to what it rests on
 * (insights, opportunities). Scrolls when long; shows a hint when empty.
 */
export function LinkPicker({
  legend,
  empty,
  items,
  selected,
  onChange,
}: {
  legend: string;
  empty: string;
  items: { id: string; label: string; meta?: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...selected, id] : selected.filter((s) => s !== id));
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 type-label text-fg">
        {legend}
        {selected.length > 0 && (
          <span className="ml-1.5 font-mono text-xs text-fg-secondary">{selected.length}</span>
        )}
      </legend>
      {items.length === 0 ? (
        <p className="type-caption text-fg-secondary">{empty}</p>
      ) : (
        <div className="flex max-h-52 flex-col gap-2 overflow-y-auto rounded-sm border border-border p-2.5">
          {items.map((item) => (
            <Checkbox
              key={item.id}
              label={item.label}
              description={item.meta}
              checked={selected.includes(item.id)}
              onChange={(e) => toggle(item.id, e.target.checked)}
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}

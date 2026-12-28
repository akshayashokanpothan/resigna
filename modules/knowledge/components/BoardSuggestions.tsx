'use client';

import { Check, X } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { useBoardSuggestions } from '../hooks/use-themes';
import type { Theme } from '../types/knowledge.types';

interface BoardSuggestionsProps {
  projectId: string;
  themes: Theme[];
  readOnly?: boolean;
  reviewing: boolean;
  onReview: (args: { id: string; accept: boolean; acceptedThemeIds: string[] }) => void;
}

/**
 * Stickies people added on a linked FigJam board (Phase 7c) or imported from
 * a Miro board (7f). Each waits here until someone accepts it into Resigna or
 * dismisses it. Themes from a board wait as columns, marked "From a board".
 */
export function BoardSuggestions({
  projectId,
  themes,
  readOnly,
  reviewing,
  onReview,
}: BoardSuggestionsProps) {
  const suggestions = useBoardSuggestions(projectId);
  const list = suggestions.data ?? [];
  if (list.length === 0) return null;
  const byId = new Map(themes.map((t) => [t.id, t]));

  return (
    <section
      aria-label="From a board"
      className="mx-3 mt-3 rounded-card border border-dashed border-accent-border bg-surface"
      data-testid="board-suggestions"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border px-4 py-2.5">
        <h3 className="type-label text-fg">From a board</h3>
        <p className="type-caption text-fg-secondary">
          {list.length} {list.length === 1 ? 'sticky' : 'stickies'} from FigJam or Miro, waiting for
          review
        </p>
      </header>
      <ul role="list" className="divide-y divide-border">
        {list.map(({ observation: o, themeIds }) => {
          const inThemes = themeIds.map((id) => byId.get(id)).filter((t): t is Theme => !!t);
          const accepted = inThemes.filter((t) => t.validationStatus === 'accepted');
          return (
            <li key={o.id} className="flex flex-wrap items-start gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="type-body-sm text-fg">{o.content}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 type-caption text-fg-secondary">
                  {inThemes.length > 0 ? (
                    <>
                      In{' '}
                      {inThemes.map((t, i) => (
                        <span key={t.id}>
                          “{t.name}”
                          {t.validationStatus === 'suggested' && (
                            <Badge tone="accent" className="ml-1">
                              New theme
                            </Badge>
                          )}
                          {i < inThemes.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </>
                  ) : (
                    'Not in a theme'
                  )}
                </p>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    leadingIcon={Check}
                    disabled={reviewing}
                    onClick={() =>
                      onReview({
                        id: o.id,
                        accept: true,
                        acceptedThemeIds: accepted.map((t) => t.id),
                      })
                    }
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    leadingIcon={X}
                    disabled={reviewing}
                    onClick={() => onReview({ id: o.id, accept: false, acceptedThemeIds: [] })}
                  >
                    Dismiss
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

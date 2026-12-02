import { splitByMatch } from '../domain/research.domain';

/**
 * Marks every match of `term` in `text`. The mark has no horizontal padding:
 * padding showed as a gap when the match ends inside a word ("onboa rding").
 */
export function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  return (
    <>
      {splitByMatch(text, term).map((part, i) =>
        part.match ? (
          <mark
            key={i}
            className="rounded-xs bg-accent-subtle text-fg [box-decoration-break:clone]"
          >
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

'use client';

import { useState } from 'react';
import { Skeleton } from '@/shared/components/Skeleton';
import { Select } from '@/shared/components/Input';
import { distribution, respondentsWhere } from './survey.domain';
import { useSurvey } from './use-survey';

/**
 * The Responses view of a survey source: how people answered the choice and
 * scale questions, and the open answers of everyone who gave one answer
 * (for example, only the people who chose "Weekly").
 */
export function SurveyResponses({ projectId, sourceId }: { projectId: string; sourceId: string }) {
  const survey = useSurvey(projectId, sourceId);
  const [filter, setFilter] = useState<{ ordinal: number; value: string } | null>(null);
  const [expanded, setExpanded] = useState(true);

  if (survey.isLoading) {
    return <Skeleton className="m-4 h-32 w-auto rounded-card" />;
  }
  if (survey.isError || !survey.data) return null;
  const { questions, responses } = survey.data;
  if (questions.length === 0) return null;

  const closed = questions.filter((q) => q.kind === 'choice' || q.kind === 'scale');
  const open = questions.filter((q) => q.kind === 'open');
  const matches = filter ? respondentsWhere(responses, filter.ordinal, filter.value) : null;

  return (
    <section
      aria-label="Survey responses"
      className="flex flex-col gap-4 border-b border-border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="survey-responses-body"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 rounded-control type-heading-sm text-fg hover:text-accent-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <span aria-hidden className="inline-block w-3 text-fg-secondary">
            {expanded ? '▾' : '▸'}
          </span>
          Responses
        </button>
        <p className="type-caption text-fg-secondary">
          {responses.length.toLocaleString('en-US')} respondents · {questions.length} questions
          {!expanded && ' · statistics hidden'}
        </p>
      </div>

      <div id="survey-responses-body" hidden={!expanded} className="flex flex-col gap-4">
        {closed.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {closed.map((q) => {
              const dist = distribution(responses, q.ordinal);
              const max = Math.max(1, ...dist.map((d) => d.count));
              return (
                <div key={q.ordinal} className="rounded-card border border-border bg-surface p-3">
                  <h3 className="mb-2 type-body-sm font-medium text-fg">{q.question}</h3>
                  <ul role="list" className="flex flex-col gap-1">
                    {dist.slice(0, 8).map((d) => {
                      const active = filter?.ordinal === q.ordinal && filter.value === d.value;
                      return (
                        <li key={d.value}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setFilter(active ? null : { ordinal: q.ordinal, value: d.value })
                            }
                            className="flex w-full items-center gap-2 rounded-control px-1 py-0.5 text-left hover:bg-layer-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
                          >
                            <span
                              className="w-28 shrink-0 truncate type-caption text-fg"
                              title={d.value}
                            >
                              {d.value}
                            </span>
                            <span className="h-2 flex-1 rounded-xs bg-layer-hover">
                              <span
                                className={`block h-2 rounded-xs ${active ? 'bg-accent-hover' : 'bg-accent'}`}
                                style={{ width: `${(d.count / max) * 100}%` }}
                              />
                            </span>
                            <span className="w-8 shrink-0 text-right type-caption text-fg-secondary">
                              {d.count}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {dist.length > 8 && (
                    <p className="mt-1 type-caption text-fg-secondary">
                      and {dist.length - 8} more answers
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {filter && matches && open.length > 0 && (
          <FilteredAnswers
            title={`${matches.length} ${matches.length === 1 ? 'respondent' : 'respondents'} who answered “${filter.value}” to “${questions.find((q) => q.ordinal === filter.ordinal)?.question ?? ''}”`}
            open={open}
            matches={matches}
            onClear={() => setFilter(null)}
          />
        )}
        {!filter && closed.length > 0 && open.length > 0 && (
          <p className="type-caption text-fg-secondary">
            Select an answer above to read what those respondents wrote.
          </p>
        )}
      </div>
    </section>
  );
}

function FilteredAnswers({
  title,
  open,
  matches,
  onClear,
}: {
  title: string;
  open: { ordinal: number; question: string }[];
  matches: { code: string; answers: Record<string, string> }[];
  onClear: () => void;
}) {
  const [ordinal, setOrdinal] = useState(open[0]?.ordinal ?? 0);
  const answers = matches.flatMap((m) => {
    const a = m.answers[String(ordinal)];
    return a ? [{ code: m.code, text: a }] : [];
  });
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="type-body-sm font-medium text-fg">{title}</h3>
        <button
          type="button"
          onClick={onClear}
          className="type-caption text-accent-text hover:underline"
        >
          Clear
        </button>
      </div>
      {open.length > 1 && (
        <Select
          size="sm"
          aria-label="Open question"
          value={String(ordinal)}
          onChange={(e) => setOrdinal(Number(e.target.value))}
          className="mb-2 w-full max-w-md"
        >
          {open.map((q) => (
            <option key={q.ordinal} value={q.ordinal}>
              {q.question.slice(0, 60)}
            </option>
          ))}
        </Select>
      )}
      <ul role="list" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {answers.slice(0, 50).map((a) => (
          <li key={a.code} className="type-body-sm text-fg">
            <span className="mr-2 type-caption text-fg-secondary">{a.code}</span>
            {a.text}
          </li>
        ))}
        {answers.length === 0 && (
          <li className="type-caption text-fg-secondary">No written answers to this question.</li>
        )}
        {answers.length > 50 && (
          <li className="type-caption text-fg-secondary">and {answers.length - 50} more</li>
        )}
      </ul>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from '@/shared/icons';
import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/Button';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { newId, SCALE_AGREE } from '../domain/guide';
import {
  QUESTION_KINDS,
  type Guide,
  type GuideQuestion,
  type GuideSection,
  type PlanMethod,
  type QuestionKind,
} from '../types/planner.types';

const KIND_LABEL: Record<QuestionKind, string> = {
  open: 'Open question',
  scale: 'Scale',
  choice: 'Choose one',
  task: 'Task',
};

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Edits a guide in place: sections, questions, probes and answer options. */
export function GuideEditor({
  guide,
  method,
  onChange,
}: {
  guide: Guide;
  method: PlanMethod;
  onChange: (guide: Guide) => void;
}) {
  const survey = method === 'survey';
  // Sections start collapsed: an outline first, details on demand.
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setSection = (i: number, patch: Partial<GuideSection>) =>
    onChange({
      sections: guide.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)),
    });
  const setQuestion = (si: number, qi: number, patch: Partial<GuideQuestion>) =>
    setSection(si, {
      questions: guide.sections[si]!.questions.map((q, n) => (n === qi ? { ...q, ...patch } : q)),
    });

  return (
    <div className="flex flex-col gap-4">
      {guide.sections.map((s, si) => {
        const isOpen = open.has(s.id);
        const count = s.questions.length;
        return (
          <section
            key={s.id}
            aria-label={`Section ${si + 1}: ${s.title}`}
            className="flex flex-col rounded-control border border-border bg-canvas/40"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={`${isOpen ? 'Collapse' : 'Expand'} section ${si + 1}: ${s.title}`}
              onClick={() => toggle(s.id)}
              className="flex items-center gap-2 rounded-control px-3 py-2.5 text-left focus-ring hover:bg-layer-hover"
            >
              <ChevronRight
                size={14}
                aria-hidden="true"
                className={isOpen ? 'rotate-90 text-fg-secondary' : 'text-fg-secondary'}
              />
              <span className="flex-1 text-sm font-medium text-fg">{s.title}</span>
              <span className="text-xs text-fg-secondary">
                {count} {count === 1 ? 'question' : 'questions'}
                {survey ? '' : ` · ${s.minutes} min`}
              </span>
            </button>
            {isOpen && (
              <div className="flex flex-col gap-3 border-t border-border p-3">
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Section ${si + 1} title`}
                    value={s.title}
                    onChange={(e) => setSection(si, { title: e.target.value })}
                    className="flex-1 font-medium"
                  />
                  {!survey && (
                    <label className="flex items-center gap-1.5 text-xs text-fg-secondary">
                      <Input
                        aria-label={`Minutes for section ${si + 1}`}
                        type="number"
                        min={0}
                        max={240}
                        value={s.minutes}
                        onChange={(e) =>
                          setSection(si, { minutes: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-16"
                      />
                      min
                    </label>
                  )}
                  <IconButton
                    icon={ArrowUp}
                    label={`Move section ${si + 1} up`}
                    size="sm"
                    disabled={si === 0}
                    onClick={() => onChange({ sections: move(guide.sections, si, si - 1) })}
                  />
                  <IconButton
                    icon={ArrowDown}
                    label={`Move section ${si + 1} down`}
                    size="sm"
                    disabled={si === guide.sections.length - 1}
                    onClick={() => onChange({ sections: move(guide.sections, si, si + 1) })}
                  />
                  <IconButton
                    icon={Trash2}
                    label={`Delete section ${si + 1}`}
                    size="sm"
                    onClick={() =>
                      onChange({ sections: guide.sections.filter((_, n) => n !== si) })
                    }
                  />
                </div>

                <ol className="flex flex-col gap-3">
                  {s.questions.map((q, qi) => (
                    <li key={q.id} className="flex flex-col gap-2 rounded-xs bg-surface p-2.5">
                      <div className="flex items-start gap-2">
                        <Textarea
                          aria-label={`Question ${qi + 1} of section ${si + 1}`}
                          rows={2}
                          value={q.text}
                          onChange={(e) => setQuestion(si, qi, { text: e.target.value })}
                          className="flex-1"
                        />
                        <div className="flex flex-col gap-1">
                          <IconButton
                            icon={ArrowUp}
                            label={`Move question ${qi + 1} up`}
                            size="sm"
                            disabled={qi === 0}
                            onClick={() =>
                              setSection(si, { questions: move(s.questions, qi, qi - 1) })
                            }
                          />
                          <IconButton
                            icon={ArrowDown}
                            label={`Move question ${qi + 1} down`}
                            size="sm"
                            disabled={qi === s.questions.length - 1}
                            onClick={() =>
                              setSection(si, { questions: move(s.questions, qi, qi + 1) })
                            }
                          />
                          <IconButton
                            icon={Trash2}
                            label={`Delete question ${qi + 1}`}
                            size="sm"
                            onClick={() =>
                              setSection(si, { questions: s.questions.filter((_, n) => n !== qi) })
                            }
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-secondary">
                        <Select
                          aria-label={`Kind of question ${qi + 1}`}
                          value={q.kind}
                          size="sm"
                          onChange={(e) => {
                            const kind = e.target.value as QuestionKind;
                            setQuestion(si, qi, {
                              kind,
                              options:
                                (kind === 'scale' || kind === 'choice') && q.options.length === 0
                                  ? kind === 'scale'
                                    ? SCALE_AGREE
                                    : ['Option 1', 'Option 2']
                                  : q.options,
                            });
                          }}
                          className="w-40"
                        >
                          {QUESTION_KINDS.filter((k) => !survey || k !== 'task').map((k) => (
                            <option key={k} value={k}>
                              {KIND_LABEL[k]}
                            </option>
                          ))}
                        </Select>
                        {q.forQuestion && (
                          <span className="truncate" title={q.forQuestion}>
                            Answers: {q.forQuestion}
                          </span>
                        )}
                      </div>
                      {(q.kind === 'scale' || q.kind === 'choice') && (
                        <Textarea
                          aria-label={`Answer options for question ${qi + 1}, one per line`}
                          rows={Math.min(Math.max(q.options.length, 2), 6)}
                          placeholder="One answer per line"
                          value={q.options.join('\n')}
                          onChange={(e) =>
                            setQuestion(si, qi, { options: e.target.value.split('\n') })
                          }
                        />
                      )}
                      {!survey && (
                        <details className="group">
                          <summary className="cursor-pointer text-xs text-fg-secondary hover:text-fg">
                            Probes
                            {q.probes.length ? ` (${q.probes.filter((p) => p.trim()).length})` : ''}
                          </summary>
                          <Textarea
                            aria-label={`Probes for question ${qi + 1}, one per line`}
                            rows={Math.min(Math.max(q.probes.length, 2), 4)}
                            placeholder="Follow-ups if the answer is thin, one per line"
                            value={q.probes.join('\n')}
                            onChange={(e) =>
                              setQuestion(si, qi, { probes: e.target.value.split('\n') })
                            }
                            className="mt-1.5"
                          />
                        </details>
                      )}
                    </li>
                  ))}
                </ol>
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    leadingIcon={Plus}
                    onClick={() =>
                      setSection(si, {
                        questions: [
                          ...s.questions,
                          {
                            id: newId(),
                            text: '',
                            kind: survey ? 'open' : 'open',
                            probes: [],
                            options: [],
                            forQuestion: null,
                          },
                        ],
                      })
                    }
                  >
                    Add question
                  </Button>
                </div>
              </div>
            )}
          </section>
        );
      })}
      <div>
        <Button
          variant="secondary"
          size="sm"
          leadingIcon={Plus}
          onClick={() => {
            const id = newId();
            setOpen((prev) => new Set(prev).add(id));
            onChange({
              sections: [
                ...guide.sections,
                { id, title: 'New section', minutes: survey ? 1 : 5, questions: [] },
              ],
            });
          }}
        >
          Add section
        </Button>
      </div>
    </div>
  );
}

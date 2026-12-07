'use client';

import { useState } from 'react';
import { Field } from '@/shared/components/Field';
import { Input, Textarea } from '@/shared/components/Input';
import { Checkbox } from '@/shared/components/Choice';
import { cn } from '@/shared/utils/cn';
import {
  EXAMPLES,
  GOAL_LABELS,
  METHOD_LABELS,
  SUGGESTED_METHODS,
  cleanList,
  toHypotheses,
  type BriefStepId,
} from '../domain/brief.domain';
import { BRIEF_METHODS, GOAL_TYPES, type BriefDraft } from '../types/brief.types';

interface Props {
  step: BriefStepId;
  draft: BriefDraft;
  onChange: (next: BriefDraft) => void;
}

/** One line per entry. Keeps the raw text locally so typing a new line works. */
function LinesField({
  id,
  label,
  helperText,
  placeholder,
  lines,
  onLines,
  examples,
  rows = 4,
}: {
  id: string;
  label: string;
  helperText?: string;
  placeholder: string;
  lines: string[];
  onLines: (lines: string[]) => void;
  examples?: readonly string[];
  rows?: number;
}) {
  const [text, setText] = useState(lines.join('\n'));
  const set = (value: string) => {
    setText(value);
    onLines(value.split('\n'));
  };
  const add = (example: string) => {
    const current = text.trim() === '' ? [] : text.replace(/\n+$/, '').split('\n');
    if (current.some((l) => l.trim().toLowerCase() === example.toLowerCase())) return;
    set([...current, example].join('\n'));
  };
  return (
    <div className="flex flex-col gap-2">
      <Field id={id} label={label} optional helperText={helperText}>
        <Textarea
          rows={rows}
          placeholder={placeholder}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </Field>
      {examples && (
        <div className="flex flex-wrap gap-2" aria-label="Examples">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => add(ex)}
              className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-fg-secondary transition-colors hover:border-fg-secondary hover:text-fg focus-ring"
            >
              + {ex}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The fields of one brief step. Used by the guided flow and the edit dialog. */
export function BriefStepFields({ step, draft, onChange }: Props) {
  const patch = (p: Partial<BriefDraft>) => onChange({ ...draft, ...p });

  switch (step) {
    case 'questions':
      return (
        <LinesField
          id="brief-questions"
          label="Research questions"
          helperText="One per line. What would you like to know by the end?"
          placeholder="Why do shoppers abandon checkout?"
          lines={draft.researchQuestions}
          onLines={(l) => patch({ researchQuestions: cleanList(l, 10) })}
          examples={EXAMPLES.questions}
        />
      );
    case 'decision':
      return (
        <div className="flex flex-col gap-4">
          <Field
            id="brief-decision"
            label="The decision"
            optional
            helperText="Knowing this helps the agent weigh what matters."
          >
            <Textarea
              rows={3}
              placeholder="Whether to rebuild onboarding next quarter"
              value={draft.decision}
              onChange={(e) => patch({ decision: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap gap-2" aria-label="Examples">
            {EXAMPLES.decision.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => patch({ decision: ex })}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-fg-secondary transition-colors hover:border-fg-secondary hover:text-fg focus-ring"
              >
                {ex}
              </button>
            ))}
          </div>
          <Field id="brief-owner" label="Who decides?" optional>
            <Input
              placeholder="Head of product"
              value={draft.decisionOwner}
              onChange={(e) => patch({ decisionOwner: e.target.value })}
            />
          </Field>
        </div>
      );
    case 'goal':
      return (
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Main goal" className="grid gap-2 sm:grid-cols-2">
            {GOAL_TYPES.map((g) => {
              const selected = draft.goalType === g;
              return (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    patch({
                      goalType: selected ? null : g,
                      methods:
                        !selected && draft.methods.length === 0
                          ? SUGGESTED_METHODS[g]
                          : draft.methods,
                    })
                  }
                  className={cn(
                    'flex flex-col gap-0.5 rounded-control border px-3 py-2.5 text-left transition-colors focus-ring',
                    selected
                      ? 'border-focus bg-surface-raised'
                      : 'border-border bg-surface hover:border-fg-secondary',
                  )}
                >
                  <span className="text-sm font-medium text-fg">{GOAL_LABELS[g].label}</span>
                  <span className="type-caption text-fg-secondary">{GOAL_LABELS[g].hint}</span>
                </button>
              );
            })}
          </div>
          <Field id="brief-goal" label="In your own words" optional>
            <Textarea
              rows={2}
              placeholder="Find out why trial users stop after day three"
              value={draft.goal}
              onChange={(e) => patch({ goal: e.target.value })}
            />
          </Field>
        </div>
      );
    case 'process':
      return (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 type-label text-fg-secondary">Methods</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {BRIEF_METHODS.map((m) => (
                <Checkbox
                  key={m}
                  label={METHOD_LABELS[m]}
                  checked={draft.methods.includes(m)}
                  onChange={(e) =>
                    patch({
                      methods: e.target.checked
                        ? [...draft.methods, m]
                        : draft.methods.filter((x) => x !== m),
                    })
                  }
                />
              ))}
            </div>
          </fieldset>
          <LinesField
            id="brief-groups"
            label="Who with?"
            helperText="One group per line."
            placeholder="Returning shoppers"
            lines={draft.participantGroups}
            onLines={(l) => patch({ participantGroups: cleanList(l, 10) })}
            rows={3}
          />
          <Field id="brief-timing" label="Timing" optional>
            <Input
              placeholder="Five interviews over two weeks"
              value={draft.timing}
              onChange={(e) => patch({ timing: e.target.value })}
            />
          </Field>
        </div>
      );
    case 'assumptions':
      return (
        <LinesField
          id="brief-hypotheses"
          label="Starting assumptions"
          helperText="One per line. The agent will look for evidence that supports and contradicts them, equally."
          placeholder="People leave because shipping costs surprise them"
          lines={draft.hypotheses.map((h) => h.text)}
          onLines={(l) => patch({ hypotheses: toHypotheses(l, draft.hypotheses) })}
          examples={EXAMPLES.assumptions}
        />
      );
    case 'context':
      return (
        <div className="flex flex-col gap-4">
          <LinesField
            id="brief-offlimits"
            label="Sensitive or off-limits topics"
            helperText="One per line. Evidence that mentions these is held back from the agent. This is a safeguard, not a guarantee."
            placeholder="Salary"
            lines={draft.offLimits}
            onLines={(l) => patch({ offLimits: cleanList(l, 20) })}
            rows={3}
          />
          <Field id="brief-background" label="What do you already know?" optional>
            <Textarea
              rows={3}
              placeholder="Earlier survey, support tickets, links…"
              value={draft.background}
              onChange={(e) => patch({ background: e.target.value })}
            />
          </Field>
        </div>
      );
  }
}

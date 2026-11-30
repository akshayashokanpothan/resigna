'use client';

import { useState } from 'react';
import { Link2, Plus, Quote, Trash2 } from 'lucide-react';
import type { Insight } from '@/modules/knowledge';
import { LinkPicker } from '@/modules/knowledge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Input, Textarea } from '@/shared/components/Input';
import { PERSONA_SECTION_HINTS, PERSONA_SECTION_LABELS, newLine } from '../domain/persona.domain';
import {
  PERSONA_SECTIONS,
  type Cite,
  type PersonaDoc,
  type PersonaLine,
  type PersonaSectionId,
} from '../types/artifacts.types';
import { CiteChip, LineFlag } from './PersonaView';

interface PersonaEditorProps {
  projectId: string;
  value: PersonaDoc;
  onChange: (doc: PersonaDoc) => void;
  /** Accepted insights a line may cite; their quotes are the quotes on offer. */
  insights: Insight[];
  participantLabels: Map<string, string>;
}

/**
 * The structured sections editor (decision P6-5): the persona's name and
 * summary, then goals, needs, pain points and behaviours as lines that each
 * cite insights, and quotes picked from the evidence behind them.
 */
export function PersonaEditor({
  projectId,
  value,
  onChange,
  insights,
  participantLabels,
}: PersonaEditorProps) {
  const [citing, setCiting] = useState<{ section: PersonaSectionId; lineId: string } | null>(null);
  const [addingQuotes, setAddingQuotes] = useState(false);

  const setSection = (section: PersonaSectionId, lines: PersonaLine[]) =>
    onChange({ ...value, sections: { ...value.sections, [section]: lines } });
  const setLine = (section: PersonaSectionId, id: string, patch: Partial<PersonaLine>) =>
    setSection(
      section,
      value.sections[section].map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );

  const insightCite = (i: Insight): Cite => ({ kind: 'insight', id: i.id, label: i.statement });
  const quotes = new Map<string, Cite>();
  for (const i of insights)
    for (const q of i.supports)
      if (!quotes.has(q.evidenceId))
        quotes.set(q.evidenceId, {
          kind: 'evidence',
          id: q.evidenceId,
          label: q.content,
          sourceId: q.sourceId,
          participant: q.participantId ? (participantLabels.get(q.participantId) ?? null) : null,
        });

  const citingLine = citing
    ? value.sections[citing.section].find((l) => l.id === citing.lineId)
    : undefined;
  const usedQuotes = new Set(
    value.sections.quotes.flatMap((l) =>
      l.cites.filter((c) => c.kind === 'evidence').map((c) => c.id),
    ),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 md:grid-cols-2">
        <Field id="persona-name" label="Persona name">
          <Input
            value={value.name}
            maxLength={200}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </Field>
        <Field id="persona-based-on" label="Based on" optional>
          <Input
            value={value.basedOn}
            placeholder="Participant codes and what they share"
            onChange={(e) => onChange({ ...value, basedOn: e.target.value })}
          />
        </Field>
        <div className="md:col-span-2">
          <Field id="persona-summary" label="Summary" optional>
            <Textarea
              rows={2}
              value={value.summary}
              onChange={(e) => onChange({ ...value, summary: e.target.value })}
            />
          </Field>
        </div>
      </div>

      {PERSONA_SECTIONS.map((section) => {
        const label = PERSONA_SECTION_LABELS[section];
        const lines = value.sections[section];
        return (
          <section
            key={section}
            aria-label={`Edit ${label}`}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4"
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <h3 className="type-heading-sm text-fg">{label}</h3>
                <p className="type-caption text-fg-secondary">{PERSONA_SECTION_HINTS[section]}</p>
              </div>
              {section === 'quotes' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Quote}
                  onClick={() => setAddingQuotes(true)}
                >
                  Add quotes
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Plus}
                  aria-label={`Add a line to ${label}`}
                  onClick={() => setSection(section, [...lines, newLine()])}
                >
                  Add line
                </Button>
              )}
            </header>
            {lines.length === 0 ? (
              <p className="type-caption text-fg-secondary">Nothing here yet.</p>
            ) : (
              <ol role="list" className="flex flex-col gap-3">
                {lines.map((line, n) => (
                  <li key={line.id} className="flex flex-col gap-1.5">
                    <div className="flex items-start gap-2">
                      {section === 'quotes' ? (
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex flex-wrap gap-1">
                            {line.cites.map((c, k) => (
                              <CiteChip
                                key={`${c.kind}-${c.id}-${k}`}
                                projectId={projectId}
                                cite={c}
                              />
                            ))}
                          </div>
                          <Input
                            size="sm"
                            aria-label={`Note for quote ${n + 1}`}
                            placeholder="Optional note, e.g. what it shows"
                            value={line.text}
                            onChange={(e) => setLine(section, line.id, { text: e.target.value })}
                          />
                        </div>
                      ) : (
                        <Textarea
                          rows={1}
                          aria-label={`${label} line ${n + 1}`}
                          value={line.text}
                          onChange={(e) => setLine(section, line.id, { text: e.target.value })}
                          className="min-w-0 flex-1"
                        />
                      )}
                      {section !== 'quotes' && (
                        <IconButton
                          icon={Link2}
                          size="sm"
                          label={`Cite insights for ${label} line ${n + 1}`}
                          onClick={() => setCiting({ section, lineId: line.id })}
                        />
                      )}
                      <IconButton
                        icon={Trash2}
                        size="sm"
                        label={`Remove ${section === 'quotes' ? 'quote' : 'line'} ${n + 1} from ${label}`}
                        onClick={() =>
                          setSection(
                            section,
                            lines.filter((l) => l.id !== line.id),
                          )
                        }
                      />
                    </div>
                    {section !== 'quotes' && line.cites.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {line.cites.map((c, k) => (
                          <CiteChip
                            key={`${c.kind}-${c.id}-${k}`}
                            projectId={projectId}
                            cite={c}
                            onRemove={() =>
                              setLine(section, line.id, {
                                cites: line.cites.filter((_, j) => j !== k),
                              })
                            }
                          />
                        ))}
                      </div>
                    )}
                    {section !== 'quotes' && <LineFlag line={line} />}
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}

      <Dialog
        open={!!citingLine}
        onClose={() => setCiting(null)}
        size="lg"
        title="Cite insights"
        description="Pick the accepted insights this line comes from. A line that cites nothing is flagged as unsupported."
      >
        {citing && citingLine && (
          <CitePicker
            key={citingLine.id}
            insights={insights}
            selected={citingLine.cites
              .filter((c) => c.kind === 'insight' && c.id)
              .map((c) => c.id!)}
            onCancel={() => setCiting(null)}
            onDone={(ids) => {
              const chosen = ids.map(
                (id) =>
                  citingLine.cites.find((c) => c.kind === 'insight' && c.id === id) ??
                  insightCite(insights.find((i) => i.id === id)!),
              );
              // Quotes, and insights the picker doesn't offer (deleted or no longer accepted), stay.
              const rest = citingLine.cites.filter(
                (c) => c.kind !== 'insight' || !c.id || !insights.some((i) => i.id === c.id),
              );
              setLine(citing.section, citingLine.id, { cites: [...chosen, ...rest] });
              setCiting(null);
            }}
          />
        )}
      </Dialog>

      <Dialog
        open={addingQuotes}
        onClose={() => setAddingQuotes(false)}
        size="lg"
        title="Add quotes"
        description="Quotes behind your accepted insights. Each one stays linked to its source."
      >
        {addingQuotes && (
          <QuotePicker
            quotes={[...quotes.values()].filter((q) => !usedQuotes.has(q.id))}
            onCancel={() => setAddingQuotes(false)}
            onDone={(ids) => {
              setSection('quotes', [
                ...value.sections.quotes,
                ...ids.map((id) => newLine('', [quotes.get(id)!])),
              ]);
              setAddingQuotes(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function CitePicker({
  insights,
  selected: initial,
  onCancel,
  onDone,
}: {
  insights: Insight[];
  selected: string[];
  onCancel: () => void;
  onDone: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState(initial);
  return (
    <div className="flex flex-col gap-4">
      <LinkPicker
        legend="Insights"
        empty="No accepted insights yet. Accept one on the Insights tab first."
        items={insights.map((i) => ({ id: i.id, label: i.statement }))}
        selected={selected}
        onChange={setSelected}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => onDone(selected)}>Done</Button>
      </div>
    </div>
  );
}

function QuotePicker({
  quotes,
  onCancel,
  onDone,
}: {
  quotes: Cite[];
  onCancel: () => void;
  onDone: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <div className="flex flex-col gap-4">
      <LinkPicker
        legend="Quotes"
        empty="No more quotes to add. Quotes come from the evidence behind accepted insights."
        items={quotes.map((q) => ({
          id: q.id!,
          label: `“${q.label}”`,
          meta: q.participant ?? undefined,
        }))}
        selected={selected}
        onChange={setSelected}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => onDone(selected)} disabled={selected.length === 0}>
          Add {selected.length > 0 ? selected.length : ''}{' '}
          {selected.length === 1 ? 'quote' : 'quotes'}
        </Button>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Link2, Plus, Quote, Trash2 } from '@/shared/icons';
import type { Insight, Opportunity } from '@/modules/knowledge';
import { LinkPicker } from '@/modules/knowledge';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { IconButton } from '@/shared/components/IconButton';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { newLine, newStage } from '../domain/artifact.domain';
import { templateOf, type SectionDef } from '../domain/templates';
import type { ArtifactDoc, ArtifactLine, Cite, CiteKind } from '../types/artifacts.types';
import { CiteChip, LineFlag } from './ArtifactView';

interface ArtifactEditorProps {
  projectId: string;
  value: ArtifactDoc;
  onChange: (doc: ArtifactDoc) => void;
  /** Accepted insights a line may cite; their quotes are the quotes on offer. */
  insights: Insight[];
  /** Accepted opportunities a line may cite. */
  opportunities: Opportunity[];
  participantLabels: Map<string, string>;
}

const CITE_WORD: Record<'insight' | 'opportunity', string> = {
  insight: 'insights',
  opportunity: 'opportunities',
};

/**
 * The structured sections editor (decision P6-5), for every template: the
 * name and summary, then each section's lines and what they cite. Quotes are
 * picked from the evidence behind accepted insights. A journey map also edits
 * its stages, and each line picks the stage it sits in.
 */
export function ArtifactEditor({
  projectId,
  value,
  onChange,
  insights,
  opportunities,
  participantLabels,
}: ArtifactEditorProps) {
  const t = templateOf(value.type);
  const cols = t.stages;
  const One = cols ? cols.one[0]!.toUpperCase() + cols.one.slice(1) : '';
  const [citing, setCiting] = useState<{ section: SectionDef; lineId: string } | null>(null);
  const [addingQuotes, setAddingQuotes] = useState<string | null>(null);

  const linesOf = (section: string) => value.sections[section] ?? [];
  const setSection = (section: string, lines: ArtifactLine[]) =>
    onChange({ ...value, sections: { ...value.sections, [section]: lines } });
  const setLine = (section: string, id: string, patch: Partial<ArtifactLine>) =>
    setSection(
      section,
      linesOf(section).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );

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
    ? linesOf(citing.section.id).find((l) => l.id === citing.lineId)
    : undefined;
  const citeKind: CiteKind = citing?.section.cite === 'opportunity' ? 'opportunity' : 'insight';
  const options =
    citeKind === 'opportunity'
      ? opportunities.map((o) => ({ id: o.id, label: o.title }))
      : insights.map((i) => ({ id: i.id, label: i.statement }));
  const usedQuotes = new Set(
    (addingQuotes ? linesOf(addingQuotes) : []).flatMap((l) =>
      l.cites.filter((c) => c.kind === 'evidence').map((c) => c.id),
    ),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 md:grid-cols-2">
        <Field id="artifact-name" label={`${t.label} name`}>
          <Input
            value={value.name}
            maxLength={200}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </Field>
        <Field id="artifact-based-on" label="Based on" optional>
          <Input
            value={value.basedOn}
            placeholder="Participant codes and what they share"
            onChange={(e) => onChange({ ...value, basedOn: e.target.value })}
          />
        </Field>
        <div className="md:col-span-2">
          <Field id="artifact-summary" label="Summary" optional>
            <Textarea
              rows={2}
              value={value.summary}
              onChange={(e) => onChange({ ...value, summary: e.target.value })}
            />
          </Field>
        </div>
      </div>

      {cols && (
        <section
          aria-label={`Edit ${cols.label.toLowerCase()}`}
          className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <h3 className="type-heading-sm text-fg">{cols.label}</h3>
              <p className="type-caption text-fg-secondary">{cols.hint}</p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              leadingIcon={Plus}
              disabled={value.stages.length >= 8}
              onClick={() =>
                onChange({
                  ...value,
                  stages: [...value.stages, newStage(`${One} ${value.stages.length + 1}`)],
                })
              }
            >
              Add {cols.one}
            </Button>
          </header>
          <ol role="list" className="flex flex-wrap gap-2">
            {value.stages.map((stage, n) => (
              <li key={stage.id} className="flex items-center gap-1">
                <Input
                  size="sm"
                  aria-label={`${One} ${n + 1} name`}
                  value={stage.name}
                  maxLength={60}
                  className="w-40"
                  onChange={(e) =>
                    onChange({
                      ...value,
                      stages: value.stages.map((s) =>
                        s.id === stage.id ? { ...s, name: e.target.value } : s,
                      ),
                    })
                  }
                />
                <IconButton
                  icon={Trash2}
                  size="sm"
                  label={`Remove ${cols.one} ${n + 1}`}
                  onClick={() =>
                    onChange({ ...value, stages: value.stages.filter((s) => s.id !== stage.id) })
                  }
                />
              </li>
            ))}
          </ol>
        </section>
      )}

      {t.sections.map((section) => {
        const label = section.label;
        const lines = linesOf(section.id);
        const isQuotes = !!section.quotes;
        return (
          <section
            key={section.id}
            aria-label={`Edit ${label}`}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4"
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <h3 className="type-heading-sm text-fg">{label}</h3>
                <p className="type-caption text-fg-secondary">{section.hint}</p>
              </div>
              {isQuotes ? (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Quote}
                  onClick={() => setAddingQuotes(section.id)}
                >
                  Add quotes
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Plus}
                  aria-label={`Add a line to ${label}`}
                  onClick={() =>
                    setSection(section.id, [...lines, newLine('', [], value.stages[0]?.id)])
                  }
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
                      {isQuotes ? (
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
                            onChange={(e) => setLine(section.id, line.id, { text: e.target.value })}
                          />
                        </div>
                      ) : (
                        <Textarea
                          rows={1}
                          aria-label={`${label} line ${n + 1}`}
                          value={line.text}
                          onChange={(e) => setLine(section.id, line.id, { text: e.target.value })}
                          className="min-w-0 flex-1"
                        />
                      )}
                      {cols && !isQuotes && (
                        <Select
                          size="sm"
                          aria-label={`${One} for ${label} line ${n + 1}`}
                          value={
                            line.stage && value.stages.some((s) => s.id === line.stage)
                              ? line.stage
                              : ''
                          }
                          onChange={(e) =>
                            setLine(section.id, line.id, { stage: e.target.value || undefined })
                          }
                          className="w-36"
                        >
                          <option value="">{cols.none}</option>
                          {value.stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name || `Unnamed ${cols.one}`}
                            </option>
                          ))}
                        </Select>
                      )}
                      {!isQuotes && section.cite !== 'none' && (
                        <IconButton
                          icon={Link2}
                          size="sm"
                          label={`Cite ${CITE_WORD[section.cite]} for ${label} line ${n + 1}`}
                          onClick={() => setCiting({ section, lineId: line.id })}
                        />
                      )}
                      <IconButton
                        icon={Trash2}
                        size="sm"
                        label={`Remove ${isQuotes ? 'quote' : 'line'} ${n + 1} from ${label}`}
                        onClick={() =>
                          setSection(
                            section.id,
                            lines.filter((l) => l.id !== line.id),
                          )
                        }
                      />
                    </div>
                    {!isQuotes && line.cites.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {line.cites.map((c, k) => (
                          <CiteChip
                            key={`${c.kind}-${c.id}-${k}`}
                            projectId={projectId}
                            cite={c}
                            onRemove={() =>
                              setLine(section.id, line.id, {
                                cites: line.cites.filter((_, j) => j !== k),
                              })
                            }
                          />
                        ))}
                      </div>
                    )}
                    {!isQuotes && <LineFlag line={line} section={section} />}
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
        title={`Cite ${CITE_WORD[citeKind === 'opportunity' ? 'opportunity' : 'insight']}`}
        description={
          citeKind === 'opportunity'
            ? 'Pick the accepted opportunities this line comes from. A line that cites nothing is flagged as unsupported.'
            : 'Pick the accepted insights this line comes from. A line that cites nothing is flagged as unsupported.'
        }
      >
        {citing && citingLine && (
          <CitePicker
            key={citingLine.id}
            legend={citeKind === 'opportunity' ? 'Opportunities' : 'Insights'}
            empty={
              citeKind === 'opportunity'
                ? 'No accepted opportunities yet. Accept one on the Opportunities tab first.'
                : 'No accepted insights yet. Accept one on the Insights tab first.'
            }
            items={options}
            selected={citingLine.cites.filter((c) => c.kind === citeKind && c.id).map((c) => c.id!)}
            onCancel={() => setCiting(null)}
            onDone={(ids) => {
              const chosen = ids.map(
                (id) =>
                  citingLine.cites.find((c) => c.kind === citeKind && c.id === id) ?? {
                    kind: citeKind,
                    id,
                    label: options.find((o) => o.id === id)?.label ?? '',
                  },
              );
              // Other kinds, and items the picker doesn't offer (deleted or no longer accepted), stay.
              const rest = citingLine.cites.filter(
                (c) => c.kind !== citeKind || !c.id || !options.some((o) => o.id === c.id),
              );
              setLine(citing.section.id, citingLine.id, { cites: [...chosen, ...rest] });
              setCiting(null);
            }}
          />
        )}
      </Dialog>

      <Dialog
        open={!!addingQuotes}
        onClose={() => setAddingQuotes(null)}
        size="lg"
        title="Add quotes"
        description="Quotes behind your accepted insights. Each one stays linked to its source."
      >
        {addingQuotes && (
          <QuotePicker
            quotes={[...quotes.values()].filter((q) => !usedQuotes.has(q.id))}
            onCancel={() => setAddingQuotes(null)}
            onDone={(ids) => {
              setSection(addingQuotes, [
                ...linesOf(addingQuotes),
                ...ids.map((id) => newLine('', [quotes.get(id)!])),
              ]);
              setAddingQuotes(null);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function CitePicker({
  legend,
  empty,
  items,
  selected: initial,
  onCancel,
  onDone,
}: {
  legend: string;
  empty: string;
  items: { id: string; label: string }[];
  selected: string[];
  onCancel: () => void;
  onDone: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState(initial);
  return (
    <div className="flex flex-col gap-4">
      <LinkPicker
        legend={legend}
        empty={empty}
        items={items}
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

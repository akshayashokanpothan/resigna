'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileSpreadsheet } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Checkbox, Radio, RadioGroup } from '@/shared/components/Choice';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { parseCsv, type ParsedCsv } from './csv';
import {
  buildSurvey,
  DEFAULT_OPTIONS,
  detectColumns,
  hashId,
  KIND_LABELS,
  MAX_BYTES,
  MAX_QUESTIONS,
  MAX_ROWS,
  type ColumnKind,
  type ColumnPlan,
  type Consent,
} from './survey.domain';
import { useImportSurvey } from './use-survey';

const CONSENTS: { id: Consent; label: string; description: string }[] = [
  {
    id: 'granted',
    label: 'Respondents agreed to research use',
    description: 'Their answers can be quoted, searched and read by AI.',
  },
  {
    id: 'limited',
    label: 'Respondents agreed to limited use',
    description:
      'Answers are kept, but left out of AI and shared pages unless you allow it per study.',
  },
  {
    id: 'not_granted',
    label: 'Respondents did not agree',
    description: 'Answers are stored but hidden from quotes, search, pages and AI.',
  },
];

const KINDS: ColumnKind[] = ['open', 'choice', 'scale', 'date', 'respondent', 'ignore'];

const titleFromFilename = (name: string) => {
  const t = name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Add source → Survey (CSV): read a survey export in the browser, check what
 * each column is, say whether respondents agreed to research use, and import.
 * Personal columns are left out unless you switch them on. Nothing leaves the
 * browser until Import.
 */
export function SurveyImportPanel({
  projectId,
  studyId,
  onClose,
}: {
  projectId: string;
  studyId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const importer = useImportSurvey(projectId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [columns, setColumns] = useState<ColumnPlan[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [consent, setConsent] = useState<Consent | null>(null);
  const [minWords, setMinWords] = useState<number>(DEFAULT_OPTIONS.minWords);
  const [mask, setMask] = useState<boolean>(DEFAULT_OPTIONS.maskContacts);
  const [sample, setSample] = useState(false);
  const [dragging, setDragging] = useState(false);

  const total = csv?.rows.length ?? 0;
  const capped = total > MAX_ROWS;
  const sampleRows = capped ? MAX_ROWS : sample ? Math.min(200, total) : null;

  const built = useMemo(
    () =>
      csv
        ? buildSurvey(csv, columns, {
            title: title || 'Survey',
            minWords,
            sampleRows,
            maskContacts: mask,
          })
        : null,
    [csv, columns, title, minWords, sampleRows, mask],
  );

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      setFileError(
        'Choose a .csv file. In Excel or Google Sheets, use Save as or Download as CSV.',
      );
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError(
        'This file is over 10 MB. Split it into smaller files and import them one by one.',
      );
      return;
    }
    const parsed = parseCsv(await file.text());
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setFileError('This file has no answers in it. The first row should be the questions.');
      return;
    }
    if (parsed.headers.length > MAX_QUESTIONS + 20) {
      setFileError(
        `This file has ${parsed.headers.length} columns. Up to ${MAX_QUESTIONS} questions can be imported.`,
      );
      return;
    }
    setCsv(parsed);
    setColumns(detectColumns(parsed));
    setTitle(titleFromFilename(file.name).slice(0, 150));
  };

  const setKind = (index: number, kind: ColumnKind) =>
    setColumns((cols) => cols.map((c) => (c.index === index ? { ...c, kind } : c)));

  const kept = columns.filter((c) => c.kind !== 'ignore' && c.kind !== 'respondent');
  const personalKept = kept.filter((c) => c.personal);
  const tooMany = kept.length > MAX_QUESTIONS;
  const hasOpen = kept.some((c) => c.kind === 'open');
  const canImport =
    !!csv && !!consent && title.trim().length > 0 && !!studyId && kept.length > 0 && !tooMany;

  const run = async () => {
    if (!csv || !consent || !built) return;
    const idColumn = columns.find((c) => c.kind === 'respondent');
    const hashes = new Map<number, string>();
    if (idColumn) {
      for (let i = 0; i < built.responses.length; i++) {
        const v = csv.rows[i]?.[idColumn.index] ?? '';
        if (v.trim()) hashes.set(i, await hashId(v));
      }
    }
    const final = idColumn
      ? buildSurvey(csv, columns, { title, minWords, sampleRows, maskContacts: mask }, hashes)
      : built;
    try {
      const sourceId = await importer.mutateAsync({
        projectId,
        studyId,
        title: title.trim(),
        consent,
        contentText: final.contentText,
        questions: final.questions,
        responses: final.responses,
        evidence: final.evidence,
      });
      onClose();
      router.push(ROUTES.source(projectId, sourceId));
    } catch {
      // The mutation shows the error; nothing was saved.
    }
  };

  if (!csv) {
    return (
      <div className="flex flex-col gap-3 pt-4">
        <label
          htmlFor="survey-file"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void choose(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed px-6 py-8 text-center',
            'transition-colors duration-fast ease-standard focus-within:outline focus-within:outline-2 focus-within:outline-focus',
            dragging
              ? 'border-accent bg-accent-subtle'
              : fileError
                ? 'border-danger bg-surface'
                : 'border-border-strong bg-surface hover:bg-layer-hover',
          )}
        >
          <FileSpreadsheet size={20} className="text-fg-secondary" aria-hidden="true" />
          <span className="text-sm text-fg">
            <span className="font-medium text-accent-text">Choose a CSV file</span> or drag it here
          </span>
          <span className="type-caption text-fg-secondary">
            A survey export, up to 10 MB and {MAX_ROWS.toLocaleString('en-US')} respondents. The
            first row holds the questions.
          </span>
          <input
            ref={fileRef}
            id="survey-file"
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            className="sr-only"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {fileError && (
          <p role="alert" className="type-caption text-danger-text">
            {fileError}
          </p>
        )}
        <p className="type-caption text-fg-secondary">
          Google Forms: Responses → ⋮ → Download responses (.csv). Typeform, SurveyMonkey and
          Microsoft Forms export CSV too.
        </p>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  const preview = csv.rows.slice(0, 5);
  return (
    <div className="flex flex-col gap-4 pt-4">
      <Field label="Survey name" error={title.trim() ? undefined : 'Give the survey a name'}>
        <Input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      {capped && (
        <Notification
          tone="warning"
          title={`This file has ${total.toLocaleString('en-US')} respondents`}
        >
          Up to {MAX_ROWS.toLocaleString('en-US')} can be imported at once, so the first{' '}
          {MAX_ROWS.toLocaleString('en-US')} will be used.
        </Notification>
      )}

      <section aria-label="Columns" className="flex flex-col gap-2">
        <h3 className="type-heading-sm text-fg">What is each column?</h3>
        <p className="type-caption text-fg-secondary">
          Open text becomes quotes. Choice and scale answers are kept for filtering. Ignored columns
          are not stored.
        </p>
        <ul
          role="list"
          className="flex max-h-64 flex-col divide-y divide-border overflow-y-auto rounded-control border border-border"
        >
          {columns.map((c) => (
            <li key={c.index} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate type-body-sm text-fg" title={c.header}>
                  {c.header}
                </p>
                <p className="truncate type-caption text-fg-secondary">
                  {preview
                    .map((r) => r[c.index] ?? '')
                    .filter(Boolean)
                    .slice(0, 2)
                    .join(' · ')}
                </p>
              </div>
              {c.personal && <Badge tone="warning">Personal</Badge>}
              <Select
                size="sm"
                aria-label={`What is “${c.header}”?`}
                value={c.kind}
                onChange={(e) => setKind(c.index, e.target.value as ColumnKind)}
                className="w-36"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            </li>
          ))}
        </ul>
        {personalKept.length > 0 && (
          <Notification tone="warning" title="You are keeping personal columns">
            {personalKept.map((c) => c.header).join(', ')} will be stored and can appear in answers.
            Switch them to Ignore unless you need them.
          </Notification>
        )}
        {tooMany && (
          <p role="alert" className="type-caption text-danger-text">
            Up to {MAX_QUESTIONS} questions can be imported. Ignore some columns.
          </p>
        )}
      </section>

      <RadioGroup legend="Did respondents agree to research use?">
        {CONSENTS.map((c) => (
          <Radio
            key={c.id}
            name="survey-consent"
            label={c.label}
            description={c.description}
            checked={consent === c.id}
            onChange={() => setConsent(c.id)}
          />
        ))}
      </RadioGroup>

      <section aria-label="Answers to keep" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Field label="Skip answers shorter than" hideLabel>
            <Select
              size="sm"
              aria-label="Skip answers shorter than"
              value={String(minWords)}
              onChange={(e) => setMinWords(Number(e.target.value))}
              className="w-56"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Keep every answer except “N/A”' : `Skip answers under ${n} words`}
                </option>
              ))}
            </Select>
          </Field>
          {!capped && total > 200 && (
            <Checkbox
              label="Try the first 200 respondents only"
              checked={sample}
              onChange={(e) => setSample(e.target.checked)}
            />
          )}
        </div>
        <Checkbox
          label="Hide emails and phone numbers in answers"
          description="Replaced with [email] and [phone] before anything is saved."
          checked={mask}
          onChange={(e) => setMask(e.target.checked)}
        />
      </section>

      {built && (
        <p
          aria-live="polite"
          className="rounded-control bg-surface px-3 py-2 type-body-sm text-fg-secondary"
        >
          {built.stats.respondents.toLocaleString('en-US')} respondents ·{' '}
          <span className="text-fg">
            {built.stats.kept.toLocaleString('en-US')} answers become quotes
          </span>
          {built.stats.skipped > 0 &&
            ` · ${built.stats.skipped.toLocaleString('en-US')} too short or empty to keep`}
          {built.stats.withContacts > 0 &&
            ` · ${built.stats.withContacts.toLocaleString('en-US')} contain an email or phone number${mask ? ' (hidden)' : ''}`}
          {!hasOpen && ' · no open-text columns, so there are no quotes'}
        </p>
      )}

      <div className="flex justify-between gap-2">
        <Button variant="ghost" onClick={() => setCsv(null)} disabled={importer.isPending}>
          Choose another file
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} disabled={importer.isPending}>
            Cancel
          </Button>
          <Button
            disabled={!canImport}
            isLoading={importer.isPending}
            loadingText="Importing…"
            onClick={() => void run()}
          >
            Import survey
          </Button>
        </div>
      </div>
      {!consent && (
        <p className="type-caption text-fg-secondary">Choose the consent option to import.</p>
      )}
    </div>
  );
}

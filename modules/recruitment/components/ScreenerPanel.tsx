'use client';

import { useState } from 'react';
import {
  CalendarPlus,
  Check,
  Link as LinkIcon,
  Mail,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { Field } from '@/shared/components/Field';
import { Input, Select, Textarea } from '@/shared/components/Input';
import { toast } from '@/shared/utils/toast';
import {
  FIT_META,
  MAX_QUESTIONS,
  STATUS_LABEL,
  cleanQuestions,
  defaultConsentText,
  newQuestion,
  splitList,
} from '../domain/screener';
import {
  useApplicants,
  useMoveApplicant,
  useSaveScreener,
  useScreener,
} from '../hooks/use-recruitment';
import type { Applicant, Screener, ScreenerQuestion } from '../types/recruitment.types';
import { InviteDialog } from './InviteDialog';

interface ScreenerPanelProps {
  projectId: string;
  studyId: string;
  studyTitle: string;
  readOnly?: boolean;
  /** Opens the session scheduler for this person (name and email filled in). */
  onSchedule?: (applicant: Applicant) => void;
}

function formUrl(token: string): string {
  return `${window.location.origin}/r/${token}`;
}

/** Recruit for a study: a public screener form and the people who applied. */
export function ScreenerPanel({
  projectId,
  studyId,
  studyTitle,
  readOnly,
  onSchedule,
}: ScreenerPanelProps) {
  const screener = useScreener(projectId, studyId);
  const applicants = useApplicants(projectId, studyId, !!screener.data);
  const [editing, setEditing] = useState(false);

  // Viewers cannot read screeners (editor-only), so the section only shows for editors.
  if (readOnly || screener.isError) return null;
  if (screener.isLoading) return null;

  const existing = screener.data ?? null;
  const list = applicants.data ?? [];

  return (
    <section aria-labelledby="study-recruit" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="study-recruit" className="text-[13px] font-medium text-fg">
          Recruit
          <span className="ml-2 font-mono text-xs font-normal text-fg-secondary">
            {existing ? list.length : ''}
          </span>
        </h2>
        {!editing && (
          <div className="flex gap-2">
            {existing && (
              <Button
                size="sm"
                variant="ghost"
                leadingIcon={LinkIcon}
                onClick={() => {
                  void navigator.clipboard
                    .writeText(formUrl(existing.token))
                    .then(() => toast.success('Link copied'));
                }}
              >
                Copy link
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={existing ? undefined : UserPlus}
              onClick={() => setEditing(true)}
            >
              {existing ? 'Edit screener' : 'Create screener'}
            </Button>
          </div>
        )}
      </div>

      {!existing && !editing && (
        <p className="type-body-sm text-fg-secondary">
          Share a short form to find people for this study. Answers are scored against your
          must-have answers, and matches come back ranked.
        </p>
      )}

      {editing && (
        <ScreenerEditor
          key={existing?.id ?? 'new'}
          projectId={projectId}
          studyId={studyId}
          studyTitle={studyTitle}
          existing={existing}
          onDone={() => setEditing(false)}
        />
      )}

      {existing && !editing && (
        <>
          <p className="type-body-sm text-fg-secondary">
            {existing.status === 'open' ? 'Taking applications' : 'Closed'} ·{' '}
            {existing.questions.length} {existing.questions.length === 1 ? 'question' : 'questions'}
          </p>
          <ApplicantList
            projectId={projectId}
            studyId={studyId}
            screener={existing}
            applicants={list}
            onSchedule={onSchedule}
          />
        </>
      )}
    </section>
  );
}

function ScreenerEditor({
  projectId,
  studyId,
  studyTitle,
  existing,
  onDone,
}: {
  projectId: string;
  studyId: string;
  studyTitle: string;
  existing: Screener | null;
  onDone: () => void;
}) {
  const { user } = useCurrentUser();
  const save = useSaveScreener(projectId, studyId);
  const [intro, setIntro] = useState(
    existing?.intro ??
      `We are researching ${studyTitle || 'a new product'} and would like to hear from you.`,
  );
  const [consent, setConsent] = useState(existing?.consentText ?? defaultConsentText());
  const [open, setOpen] = useState(existing ? existing.status === 'open' : true);
  const [questions, setQuestions] = useState<ScreenerQuestion[]>(
    existing?.questions ?? [newQuestion('q1')],
  );

  const change = (id: string, patch: Partial<ScreenerQuestion>) =>
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));

  async function submit() {
    if (!user) return;
    try {
      await save.mutateAsync({
        existing,
        userId: user.id,
        input: {
          intro: intro.trim(),
          consentText: consent.trim(),
          questions: cleanQuestions(questions),
          status: open ? 'open' : 'closed',
        },
      });
      onDone();
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
      <Field id="screener-intro" label="Introduction">
        <Textarea rows={2} value={intro} onChange={(e) => setIntro(e.target.value)} />
      </Field>

      <div className="flex flex-col gap-3">
        <p className="type-label text-fg-secondary">Questions</p>
        {questions.map((q, index) => (
          <div key={q.id} className="flex flex-col gap-2 rounded-card border border-border p-3">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field id={`${q.id}-text`} label={`Question ${index + 1}`}>
                  <Input value={q.text} onChange={(e) => change(q.id, { text: e.target.value })} />
                </Field>
              </div>
              <div className="w-32 shrink-0">
                <Field id={`${q.id}-type`} label="Answer">
                  <Select
                    value={q.type}
                    onChange={(e) =>
                      change(q.id, { type: e.target.value as ScreenerQuestion['type'] })
                    }
                  >
                    <option value="choice">Choose one</option>
                    <option value="text">Free text</option>
                  </Select>
                </Field>
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove question ${index + 1}`}
                onClick={() => setQuestions((qs) => qs.filter((x) => x.id !== q.id))}
              >
                <Trash2 size={14} aria-hidden />
              </Button>
            </div>
            {q.type === 'choice' && (
              <div className="grid gap-2 sm:grid-cols-2">
                <Field id={`${q.id}-options`} label="Options" helperText="Separate with commas.">
                  <Input
                    defaultValue={q.options.join(', ')}
                    onBlur={(e) => change(q.id, { options: splitList(e.target.value) })}
                  />
                </Field>
                <Field
                  id={`${q.id}-accept`}
                  label="Must be one of"
                  optional
                  helperText="Leave empty to accept any answer."
                >
                  <Input
                    defaultValue={q.accept.join(', ')}
                    onBlur={(e) => change(q.id, { accept: splitList(e.target.value) })}
                  />
                </Field>
              </div>
            )}
          </div>
        ))}
        {questions.length < MAX_QUESTIONS && (
          <div>
            <Button
              size="sm"
              variant="ghost"
              leadingIcon={Plus}
              onClick={() =>
                setQuestions((qs) => [...qs, newQuestion(`q${Date.now().toString(36)}`)])
              }
            >
              Add question
            </Button>
          </div>
        )}
      </div>

      <Field id="screener-consent" label="Consent shown on the form">
        <Textarea rows={2} value={consent} onChange={(e) => setConsent(e.target.value)} />
      </Field>

      <Checkbox
        checked={open}
        onChange={(e) => setOpen(e.target.checked)}
        label="Taking applications"
      />

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} isLoading={save.isPending}>
          Save screener
        </Button>
      </div>
    </div>
  );
}

function ApplicantList({
  projectId,
  studyId,
  screener,
  applicants,
  onSchedule,
}: {
  projectId: string;
  studyId: string;
  screener: Screener;
  applicants: Applicant[];
  onSchedule?: (applicant: Applicant) => void;
}) {
  const move = useMoveApplicant(projectId, studyId);
  const [inviting, setInviting] = useState<Applicant | null>(null);
  if (applicants.length === 0) {
    return (
      <p className="type-body-sm text-fg-secondary">
        No applicants yet. Copy the link and share it where your audience is.
      </p>
    );
  }
  const order = { strong: 0, partial: 1, no: 2 } as const;
  const sorted = [...applicants].sort((a, b) => order[a.fit] - order[b.fit]);
  return (
    <>
      <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
        {sorted.map((a) => {
          const fit = FIT_META[a.fit];
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{a.name}</p>
                <p className="truncate type-body-sm text-fg-secondary">
                  {screener.questions
                    .filter((q) => a.answers[q.id])
                    .map((q) => a.answers[q.id])
                    .join(' · ')}
                </p>
              </div>
              <Badge tone={fit.tone} dot>
                {fit.label}
              </Badge>
              <Badge>{STATUS_LABEL[a.status]}</Badge>
              {(a.status === 'applied' || a.status === 'declined') && (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={Check}
                  onClick={() => move.mutate({ id: a.id, status: 'shortlisted' })}
                >
                  Shortlist
                </Button>
              )}
              {(a.status === 'applied' || a.status === 'shortlisted' || a.status === 'invited') && (
                <Button size="sm" variant="ghost" leadingIcon={Mail} onClick={() => setInviting(a)}>
                  {a.status === 'invited' ? 'Resend' : 'Invite'}
                </Button>
              )}
              {onSchedule && (a.status === 'shortlisted' || a.status === 'invited') && (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={CalendarPlus}
                  onClick={() => onSchedule(a)}
                >
                  Schedule
                </Button>
              )}
              {a.status !== 'declined' && a.status !== 'booked' && (
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={X}
                  onClick={() => move.mutate({ id: a.id, status: 'declined' })}
                >
                  Decline
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <InviteDialog
        projectId={projectId}
        studyId={studyId}
        applicant={inviting}
        onClose={() => setInviting(null)}
      />
    </>
  );
}

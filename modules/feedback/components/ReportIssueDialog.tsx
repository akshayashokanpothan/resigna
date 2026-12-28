'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, ImagePlus, X } from '@/shared/icons';
import { useFirstWorkspace } from '@/modules/workspace';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Textarea } from '@/shared/components/Input';
import { RELEASE_CHANNEL } from '@/shared/constants/release';
import { cn } from '@/shared/utils/cn';
import { useFeedbackStore } from '@/stores/feedback.store';
import {
  addScreenshots,
  CATEGORY_LABELS,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  formatIssueRef,
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  MAX_SCREENSHOTS,
  PRIORITY_LABELS,
  TITLE_MAX,
  TITLE_MIN,
  type IssueCategory,
  type IssuePriority,
} from '../domain/feedback.domain';
import { useSubmitIssue } from '../hooks/use-feedback';

function Chips<T extends string>({
  label,
  value,
  options,
  names,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  names: Record<T, string>;
  onChange: (next: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'inline-flex h-7 items-center rounded-pill border px-3 type-label transition-colors duration-fast focus-ring',
            value === option
              ? 'border-accent bg-accent-subtle text-fg'
              : 'border-border text-fg-secondary hover:border-border-strong hover:text-fg',
          )}
        >
          {names[option]}
        </button>
      ))}
    </div>
  );
}

/** "Report an issue": category, title, what happened, priority and up to 3 screenshots. */
export function ReportIssueDialog() {
  const open = useFeedbackStore((s) => s.dialogOpen);
  const close = useFeedbackStore((s) => s.closeDialog);
  const { workspace } = useFirstWorkspace();
  const submit = useSubmitIssue();

  const [category, setCategory] = useState<IssueCategory>('bug');
  const [priority, setPriority] = useState<IssuePriority>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [sentRef, setSentRef] = useState<string | null>(null);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function reset() {
    setCategory('bug');
    setPriority('medium');
    setTitle('');
    setDescription('');
    setFiles([]);
    setNotice(null);
    setTouched(false);
    setSentRef(null);
    submit.reset();
  }
  function onClose() {
    close();
    // Wait for the closing animation before clearing the form.
    setTimeout(reset, 250);
  }

  function addFiles(incoming: File[]) {
    const result = addScreenshots(files, incoming);
    setFiles(result.files);
    setNotice(result.notice);
  }

  const titleError =
    title.trim().length < TITLE_MIN ? `Give it a short title (at least ${TITLE_MIN} letters).` : '';
  const descriptionError =
    description.trim().length < DESCRIPTION_MIN
      ? 'Tell us what happened and what you expected (a sentence or two).'
      : '';

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (titleError || descriptionError) return;
    try {
      const result = await submit.mutateAsync({
        workspaceId: workspace?.id ?? null,
        category,
        priority,
        title,
        description,
        screenshots: files,
        pageUrl: window.location.href,
        userAgent: navigator.userAgent,
        releaseChannel: RELEASE_CHANNEL,
      });
      setSentRef(formatIssueRef(result.refNumber));
    } catch {
      // The mutation shows the error.
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={sentRef ? 'Thanks, we have it' : 'Report an issue'}
      description={
        sentRef
          ? undefined
          : 'Resigna is in early access. Tell us what went wrong and we will look at it.'
      }
    >
      {sentRef ? (
        <div className="flex flex-col items-start gap-3">
          <p className="type-body-sm text-fg-secondary">Your reference:</p>
          <p
            className="rounded-control border border-border bg-canvas px-3 py-2 font-mono text-xl font-semibold text-fg"
            data-testid="issue-ref"
          >
            {sentRef}
          </p>
          <p className="type-body-sm text-fg-secondary">
            Quote this if you write to us. You can see your reports under Settings, Reported issues.
          </p>
          <Button leadingIcon={Check} onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={onSubmit}
          onPaste={(e) => {
            const pasted = Array.from(e.clipboardData.files);
            if (pasted.length > 0) {
              e.preventDefault();
              addFiles(pasted);
            }
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <span className="type-label text-fg">What is it about?</span>
            <Chips
              label="Category"
              value={category}
              options={ISSUE_CATEGORIES}
              names={CATEGORY_LABELS}
              onChange={setCategory}
            />
          </div>

          <Field id="issue-title" label="Title" error={touched ? titleError : ''}>
            <Input
              autoComplete="off"
              maxLength={TITLE_MAX}
              placeholder="Themes pill covers the board"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field
            id="issue-description"
            label="What happened? What did you expect?"
            error={touched ? descriptionError : ''}
          >
            <Textarea
              rows={4}
              maxLength={DESCRIPTION_MAX}
              placeholder="Describe the steps, what you saw, and what you expected."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <div className="flex flex-col gap-1.5">
            <span className="type-label text-fg">Priority</span>
            <Chips
              label="Priority"
              value={priority}
              options={ISSUE_PRIORITIES}
              names={PRIORITY_LABELS}
              onChange={setPriority}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="type-label text-fg">
              Screenshots{' '}
              <span className="font-normal text-fg-secondary">(optional, up to 3, 5 MB each)</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {files.map((file, index) => (
                <div
                  key={`${file.name}-${index}`}
                  className="relative size-16 overflow-hidden rounded-control border border-border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previews[index]}
                    alt={`Screenshot ${index + 1}: ${file.name}`}
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove screenshot ${index + 1}`}
                    onClick={() => setFiles(files.filter((_, i) => i !== index))}
                    className="absolute top-0.5 right-0.5 inline-flex size-5 items-center justify-center rounded-full bg-canvas/80 text-fg hover:bg-canvas focus-ring"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {files.length < MAX_SCREENSHOTS && (
                <label className="flex h-16 min-w-40 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-border-strong px-3 type-caption text-fg-secondary hover:text-fg focus-within:outline-2 focus-within:outline-accent">
                  <ImagePlus size={16} aria-hidden="true" />
                  Choose or paste an image · {files.length} of {MAX_SCREENSHOTS}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    className="sr-only"
                    aria-label="Add screenshots"
                    onChange={(e) => {
                      addFiles(Array.from(e.target.files ?? []));
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
            {notice && (
              <p role="status" className="type-caption text-warning-text">
                {notice}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="type-caption text-fg-secondary">
              We add the page you were on and your browser. Nothing else.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" onClick={onClose} type="button">
                Cancel
              </Button>
              <Button type="submit" isLoading={submit.isPending} loadingText="Sending…">
                Send report
              </Button>
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
}

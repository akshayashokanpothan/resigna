'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, NotebookPen, Pencil, Upload } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { Dialog } from '@/shared/components/Dialog';
import { Textarea } from '@/shared/components/Input';
import { toast } from '@/shared/utils/toast';
import { formatClock, MAX_NOTES_LENGTH, parseNotes } from '../domain/notes.domain';
import { useSaveSourceNotes, useSourceNotes } from '../hooks/use-research';
import type { ResearchSource } from '../types/research.types';

const MAX_FILE_BYTES = 200_000;

interface ResearcherNotesProps {
  source: ResearchSource;
  readOnly: boolean;
}

/**
 * Researcher notes on a source: what the researcher noticed, kept apart from
 * what the participant said. Never shown or counted as a participant quote.
 */
export function ResearcherNotes({ source, readOnly }: ResearcherNotesProps) {
  const notes = useSourceNotes(source.projectId, source.id);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const list = notes.data ?? [];
  const hasNotes = Boolean(source.notesText);

  return (
    <section
      aria-label="Researcher notes"
      className="border-b border-border bg-canvas/40 px-5 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {hasNotes ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? 'Collapse researcher notes' : 'Expand researcher notes'}
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-1 rounded-control text-fg-secondary hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            {open ? (
              <ChevronDown size={14} aria-hidden="true" />
            ) : (
              <ChevronRight size={14} aria-hidden="true" />
            )}
          </button>
        ) : (
          <NotebookPen size={14} aria-hidden="true" className="text-fg-secondary" />
        )}
        <h2 className="type-label text-fg">Researcher notes</h2>
        <Badge tone="info">Researcher note</Badge>
        {hasNotes && (
          <span className="type-caption text-fg-secondary">
            {list.length} {list.length === 1 ? 'note' : 'notes'}
            {source.notesHaveTimestamps ? ' · with timestamps' : ' · whole interview'}
          </span>
        )}
        {!readOnly && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            leadingIcon={hasNotes ? Pencil : NotebookPen}
            onClick={() => setEditing(true)}
          >
            {hasNotes ? 'Edit notes' : 'Add notes'}
          </Button>
        )}
      </div>

      {!hasNotes ? (
        <p className="mt-1 type-caption text-fg-secondary">
          Notes you took during the interview. They give AI context and can sit beside what a
          participant said, but they are never a participant quote and can’t create an insight on
          their own.
        </p>
      ) : !open ? null : (
        <ul className="mt-2 flex max-h-56 flex-col gap-1.5 overflow-y-auto">
          {list.map((note) => (
            <li
              key={note.id}
              className="rounded-control border border-border bg-surface px-3 py-2 text-[13px]"
            >
              <div className="flex items-start gap-2">
                {note.startMs !== null && (
                  <span className="mt-px shrink-0 rounded-xs bg-layer-hover px-1.5 font-mono text-xs text-fg-secondary">
                    {formatClock(note.startMs)}
                  </span>
                )}
                <p className="whitespace-pre-wrap text-fg">{note.content}</p>
              </div>
              {note.startMs !== null && (
                <p className="mt-1 type-caption text-fg-secondary">
                  {note.anchorSnippet
                    ? `At this point in the transcript: “${note.anchorSnippet}”`
                    : 'Not matched to the transcript (it has no timing here, or this time is past its end).'}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && editing && <NotesDialog source={source} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** Mounted only while open, so it always starts from the saved notes. */
function NotesDialog({ source, onClose }: { source: ResearchSource; onClose: () => void }) {
  const save = useSaveSourceNotes(source.projectId, source.id);
  const [text, setText] = useState(source.notesText ?? '');
  const [timestamps, setTimestamps] = useState(source.notesHaveTimestamps);
  const fileInput = useRef<HTMLInputElement>(null);

  const parsed = parseNotes(text, timestamps);
  const timed = parsed.filter((n) => n.tsMs !== null).length;
  const tooLong = text.length > MAX_NOTES_LENGTH;

  const readFile = async (file: File) => {
    if (!/\.(txt|md|markdown)$/i.test(file.name)) {
      toast.error('Add a .txt or .md file, or paste your notes.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error('That file is too large for notes. Paste the part you need instead.');
      return;
    }
    const content = await file.text();
    setText((current) => (current.trim() ? `${current.trimEnd()}\n${content}` : content));
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="Researcher notes"
      description="Paste what you noticed during the interview, or add a .txt or .md file. Use participant codes (like P04), not names."
    >
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (tooLong) return;
          try {
            await save.mutateAsync({ notesText: text, notesHaveTimestamps: timestamps });
            onClose();
          } catch {
            // The mutation shows the error.
          }
        }}
      >
        <Textarea
          aria-label="Researcher notes"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            timestamps
              ? '12:40 seemed unsure about the price\n18:05 laughed, then went quiet'
              : 'Seemed tired at the start\nHesitated whenever pricing came up'
          }
        />
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            className="sr-only"
            tabIndex={-1}
            aria-label="Add a notes file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) await readFile(file);
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Upload}
            onClick={() => fileInput.current?.click()}
          >
            Add a file
          </Button>
          <Checkbox
            label="My notes have timestamps"
            checked={timestamps}
            onChange={(e) => setTimestamps(e.target.checked)}
          />
        </div>
        <p className="type-caption text-fg-secondary">
          {timestamps
            ? `Start a line with the time, like 12:40, 1:02:15 or [12:40], to link it to that moment in the transcript. Lines without a time continue the note above. ${timed} of ${parsed.length} ${parsed.length === 1 ? 'note has' : 'notes have'} a time.`
            : 'Without timestamps, each line is a note about the whole interview.'}
        </p>
        {tooLong && (
          <p role="alert" className="type-caption text-danger-text">
            Notes can be up to {MAX_NOTES_LENGTH.toLocaleString('en-US')} characters.
          </p>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={save.isPending} loadingText="Saving…" disabled={tooLong}>
            {text.trim() ? 'Save notes' : 'Remove notes'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

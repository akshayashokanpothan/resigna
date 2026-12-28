'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, MessageSquarePlus, Quote } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { useFillHeight } from '@/shared/hooks/use-fill-height';
import { cn } from '@/shared/utils/cn';
import { createOffsetMap } from '@/shared/utils/text-offsets';
import { formatMs, pieces, trimRange } from '../domain/knowledge.domain';
import type { Evidence, PiiFlag, SourceSegment, SourceSpeaker } from '../types/knowledge.types';

/** A selection in the source text, in code points (what the database stores). */
export interface TextSelection {
  startOffset: number;
  endOffset: number;
  content: string;
  segment: SourceSegment | null;
}

interface SourceReaderProps {
  text: string;
  segments: SourceSegment[];
  evidence: Evidence[];
  speakers: SourceSpeaker[];
  participantLabels: Map<string, string>;
  readOnly?: boolean;
  focusedEvidenceId: string | null;
  onFocusEvidence: (id: string | null) => void;
  onSaveEvidence: (selection: TextSelection) => void;
  onAddObservation: (selection: TextSelection) => void;
  /** Personal-data flags to mark in the text (suggested or confirmed). */
  piiFlags?: PiiFlag[];
  onFocusPii?: (id: string) => void;
  onFlagPii?: (selection: TextSelection) => void;
}

interface Block {
  key: string;
  start: number;
  end: number;
  segment: SourceSegment | null;
}

/** The UTF-16 offset a DOM point stands for, using each text piece's data-start. */
function domPointToOffset(root: HTMLElement, node: Node, offset: number): number | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const piece = node.parentElement?.closest<HTMLElement>('[data-start]');
    if (!piece || !root.contains(piece)) return null;
    return Number(piece.dataset.start) + offset;
  }
  const el = node as HTMLElement;
  const children = el.childNodes;
  if (offset < children.length) {
    const child = children[offset]!;
    const target =
      child instanceof HTMLElement
        ? child.matches('[data-start]')
          ? child
          : child.querySelector<HTMLElement>('[data-start]')
        : child.parentElement?.closest<HTMLElement>('[data-start]');
    return target ? Number(target.dataset.start) : null;
  }
  const all = el.querySelectorAll<HTMLElement>('[data-start]');
  const last = all[all.length - 1];
  return last ? Number(last.dataset.start) + (last.textContent?.length ?? 0) : null;
}

/**
 * The source text, split into its segments (speaker turns, cues, rows, pages),
 * with saved evidence highlighted. Select text to save it as evidence or to
 * start an observation from it. The text itself is never editable.
 */
export function SourceReader({
  text,
  segments,
  evidence,
  speakers,
  participantLabels,
  readOnly = false,
  focusedEvidenceId,
  onFocusEvidence,
  onSaveEvidence,
  onAddObservation,
  piiFlags = [],
  onFocusPii,
  onFlagPii,
}: SourceReaderProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fill = useFillHeight();
  const [selection, setSelection] = useState<{
    value: TextSelection;
    top: number;
    left: number;
  } | null>(null);

  const map = useMemo(() => createOffsetMap(text), [text]);

  const blocks: Block[] = useMemo(() => {
    if (segments.length === 0) return [{ key: 'all', start: 0, end: text.length, segment: null }];
    return segments.map((s) => ({
      key: s.id,
      start: map.toUtf16(s.startOffset),
      end: map.toUtf16(s.endOffset),
      segment: s,
    }));
  }, [segments, text.length, map]);

  const suggested = useMemo(
    () => new Set(evidence.filter((e) => e.validationStatus === 'suggested').map((e) => e.id)),
    [evidence],
  );
  const piiById = useMemo(() => new Map(piiFlags.map((f) => [`pii:${f.id}`, f])), [piiFlags]);

  // Evidence and personal-data flags share one highlight layer; flag ids carry a "pii:" prefix.
  const highlights = useMemo(
    () => [
      ...evidence
        .filter((e) => e.startOffset != null && e.endOffset != null)
        .map((e) => ({
          id: e.id,
          start: map.toUtf16(e.startOffset!),
          end: map.toUtf16(e.endOffset!),
        })),
      ...piiFlags.map((f) => ({
        id: `pii:${f.id}`,
        start: map.toUtf16(f.startOffset),
        end: map.toUtf16(f.endOffset),
      })),
    ],
    [evidence, piiFlags, map],
  );

  const speakerWho = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of speakers) {
      if (s.participantId) {
        const label = participantLabels.get(s.participantId);
        if (label && label.toLowerCase() !== s.speaker.toLowerCase()) m.set(s.speaker, label);
      } else if (s.isResearcher) {
        m.set(s.speaker, 'Researcher');
      }
    }
    return m;
  }, [speakers, participantLabels]);

  const readSelection = useCallback(() => {
    const root = rootRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setSelection(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) {
      setSelection(null);
      return;
    }
    const a = domPointToOffset(root, range.startContainer, range.startOffset);
    const b = domPointToOffset(root, range.endContainer, range.endOffset);
    if (a == null || b == null) return setSelection(null);
    const trimmed = trimRange(text, a, b);
    if (!trimmed) return setSelection(null);
    const [start, end] = trimmed;
    const startOffset = map.toCodePoint(start);
    const rect = range.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    setSelection({
      value: {
        startOffset,
        endOffset: map.toCodePoint(end),
        content: text.slice(start, end),
        segment:
          segments.find((s) => s.startOffset <= startOffset && startOffset < s.endOffset) ?? null,
      },
      top: rect.top - rootRect.top + root.scrollTop - 44,
      left: Math.max(0, Math.min(rect.left - rootRect.left, rootRect.width - 320)),
    });
  }, [map, segments, text]);

  useEffect(() => {
    const clear = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) setSelection(null);
    };
    document.addEventListener('selectionchange', clear);
    return () => document.removeEventListener('selectionchange', clear);
  }, []);

  // Bring focused evidence into view (from the panel or a link with ?evidence=).
  useEffect(() => {
    if (!focusedEvidenceId) return;
    const el = rootRef.current?.querySelector(`[data-evidence~="${focusedEvidenceId}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusedEvidenceId]);

  const act = (fn: (s: TextSelection) => void) => {
    if (!selection) return;
    fn(selection.value);
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        fill.ref(node);
      }}
      style={fill.style}
      className="relative max-h-[70vh] overflow-y-auto px-5 py-4"
      onMouseUp={readOnly ? undefined : readSelection}
      onKeyUp={readOnly ? undefined : readSelection}
      data-testid="source-reader"
    >
      <div className="flex max-w-[76ch] flex-col gap-3 2xl:max-w-[92ch]">
        {blocks.map((block) => {
          const seg = block.segment;
          const meta = [
            seg?.startMs != null ? formatMs(seg.startMs) : null,
            seg?.pageNumber != null && seg.kind !== 'turn' ? `Page ${seg.pageNumber}` : null,
            seg?.speaker && speakerWho.get(seg.speaker)
              ? `${seg.speaker} = ${speakerWho.get(seg.speaker)}`
              : null,
          ].filter(Boolean);
          return (
            <div key={block.key} className="group flex gap-3">
              {segments.length > 0 && (
                <div
                  aria-hidden={meta.length === 0}
                  className="w-16 shrink-0 select-none pt-0.5 text-right font-mono type-caption text-fg-muted"
                >
                  {meta.map((m) => (
                    <div key={m} className="truncate" title={m ?? undefined}>
                      {m}
                    </div>
                  ))}
                </div>
              )}
              <p
                className={cn(
                  'min-w-0 flex-1 whitespace-pre-wrap break-words type-body leading-relaxed text-fg',
                  seg?.kind === 'row' && 'rounded-control border border-border px-3 py-2',
                )}
              >
                {pieces(block.start, block.end, highlights).map((p) => {
                  const slice = text.slice(p.start, p.end);
                  if (p.evidenceIds.length === 0) {
                    return (
                      <span key={p.start} data-start={p.start}>
                        {slice}
                      </span>
                    );
                  }
                  const evidenceIds = p.evidenceIds.filter((id) => !id.startsWith('pii:'));
                  const pii = p.evidenceIds.map((id) => piiById.get(id)).filter((f) => !!f);
                  const flag = pii[0];
                  if (evidenceIds.length === 0 && flag) {
                    return (
                      <mark
                        key={p.start}
                        data-start={p.start}
                        data-pii={flag.id}
                        title={
                          flag.validationStatus === 'accepted'
                            ? 'Personal data: hidden from AI'
                            : 'Possible personal data: review it in AI suggestions'
                        }
                        onClick={() => onFocusPii?.(flag.id)}
                        className={cn(
                          'cursor-pointer rounded-xs bg-transparent text-fg underline decoration-2 underline-offset-4',
                          flag.validationStatus === 'accepted'
                            ? 'decoration-warning decoration-solid'
                            : 'decoration-warning decoration-dotted',
                        )}
                      >
                        {slice}
                      </mark>
                    );
                  }
                  const focused = focusedEvidenceId && evidenceIds.includes(focusedEvidenceId);
                  const onlySuggested = evidenceIds.every((id) => suggested.has(id));
                  return (
                    <mark
                      key={p.start}
                      data-start={p.start}
                      data-evidence={evidenceIds.join(' ')}
                      data-suggested={onlySuggested || undefined}
                      title={
                        onlySuggested
                          ? 'AI suggestion: accept or dismiss it in AI suggestions'
                          : undefined
                      }
                      onClick={() => onFocusEvidence(evidenceIds[0]!)}
                      className={cn(
                        'cursor-pointer rounded-xs text-fg transition-colors duration-fast',
                        onlySuggested
                          ? 'bg-transparent underline decoration-accent decoration-dashed decoration-2 underline-offset-4'
                          : [
                              evidenceIds.length > 1 ? 'bg-accent/35' : 'bg-accent-subtle',
                              'underline decoration-accent-border decoration-2 underline-offset-4',
                            ],
                        pii.length > 0 && 'outline-dotted outline-1 outline-warning',
                        focused && 'bg-accent/45 ring-1 ring-accent',
                      )}
                    >
                      {slice}
                    </mark>
                  );
                })}
              </p>
            </div>
          );
        })}
      </div>

      {selection && !readOnly && (
        <div
          role="toolbar"
          aria-label="Selected text"
          className="absolute z-10 flex items-center gap-1 rounded-control border border-border bg-surface-raised p-1 shadow-overlay"
          style={{ top: Math.max(0, selection.top), left: selection.left }}
          onMouseUp={(e) => e.stopPropagation()}
        >
          <Button size="sm" leadingIcon={Quote} onClick={() => act(onSaveEvidence)}>
            Save as evidence
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={MessageSquarePlus}
            onClick={() => act(onAddObservation)}
          >
            Add observation
          </Button>
          {onFlagPii && (
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={EyeOff}
              onClick={() => act(onFlagPii)}
            >
              Personal data
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

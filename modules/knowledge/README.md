# modules/knowledge

**Status:** Phase 3 (Structured research), built 29 Nov 2026.

Layer 2 of the Knowledge Model, Organize: evidence, observations, tags and the structure of each source (migrations 0008, 0009, 0012).

## What it does

- **Source viewer** (`SourceWorkspace`, `SourceReader`): the source text split into its segments (speaker turns, subtitle cues, survey rows, PDF pages) with times and pages in the margin. Select text to **save it as evidence** or **add an observation** from it. Saved evidence is highlighted; click a highlight to find it in the panel.
- **Evidence** is always the exact words of the source: offsets are Unicode code points (`shared/utils/text-offsets.ts`), and the database rejects any quote that doesn't match the text (0008 trigger). A selection that starts at a "P04: " label quotes the words only. Evidence is attributed to the speaker's participant.
- **Speakers**: who each speaker label is (participant, researcher or not linked). Changing it re-attributes that speaker's evidence.
- **Observations**: something noticed, in the researcher's words, linked to supporting evidence. Listed on the project's Observations tab; each evidence link opens the source with the quote focused (`?evidence=`).
- **Tags** on evidence and observations (create on the fly).
- **Traceability both ways**: evidence → source → participant → study → project, and evidence → everything that uses it (`evidence_usage()`), shown under "Where it's used".

## Notes

- Text extraction and segmentation live in `modules/research/extraction` and run as a background job (`modules/jobs`).
- AI never reads these tables directly: it goes through `ai_eligible_evidence()` (see `modules/ai`).

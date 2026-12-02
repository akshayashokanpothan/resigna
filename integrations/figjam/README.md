# Resigna for FigJam and Figma (Phases 7b, 7c and 7f)

A FigJam plugin that places a Resigna project on a board and keeps the two in step:

- each accepted **theme** becomes a section, plus a "Not in a theme yet" section;
- each accepted **observation** becomes a yellow sticky in every theme it belongs to;
- the **quotes** behind it become blue stickies under it, with the participant code and a link
  back to the source in Resigna. Quotes from people who withdrew consent, from sensitive sources,
  or that were dismissed never leave Resigna.

While the plugin is open it compares the board and Resigna every 3 seconds, both ways.

**Resigna → FigJam (7b).** Resigna owns the words; people own the layout: stickies that are
already on the board stay where they were moved, and a sticky someone deletes stays deleted (until
**Put back removed stickies**).

**FigJam → Resigna (7c).**

- Moving an observation's sticky into another theme's section moves it to that theme; into "Not
  in a theme yet" takes it out of its theme. Alt-drag (a copy) adds it to the other theme too.
- Renaming a section renames the theme.
- A new section, once you name it, becomes a suggested theme; a new sticky in a section becomes a
  suggested observation. Both wait under **Themes** in Resigna ("From FigJam") to be accepted or
  dismissed, and until then you can keep editing the sticky's words.
- Quotes and consent never change from FigJam, words of accepted observations are put back, and
  deleting a sticky only takes it off the board. Other copies become plain stickies, and sections
  and stickies that were on the page before two-way sync started stay yours.

Resigna remembers which sticky is which (`canvases`, `canvas_nodes`, migration 0024) and logs
every change made from a board (`canvas_sync_log`, migration 0025). The plugin's rules are pure
functions in `src/layout.ts` (`planBoard`, `detectChanges`, `tagsAfterApply`) with tests.

**Figma design files (7f).** Run the same plugin in a Figma design file to place a persona,
journey map, report, summary or opportunity map as one auto-layout frame. Every line shows what
it rests on ("2 insights · 1 quote ↗") and links to the artifact in Resigna; each quote links to
its place in the source. Quotes Resigna won't share (consent withdrawn, sensitive source) are
left out. **Update placed artifacts** redraws, in place, any frame that changed in Resigna; the
panel also checks when it opens. A frame remembers its artifact in plugin data
(`resigna.artifact`). The drawing plan is `src/design.ts` (tested); `src/design-main.ts` draws it.

## Build

```
npm run figjam:build     # integrations/figjam/dist/code.js + ui.html
npm run figjam:watch     # rebuild on change
```

`src/layout.ts` is the plan (what to add, change and remove, and where new stickies go) with no
Figma API, tested in `src/layout.test.ts`. `src/code.ts` starts `src/board-main.ts` in FigJam
(applies the plan to the board) or `src/design-main.ts` in a Figma design file. `src/ui.ts` is
the panel: sign-in, project picker and refresh, talking to `/api/v1` (`docs/api/v1.md`).

## Try it in Figma (development)

1. Install the **Figma desktop app** (plugins in development only run there).
2. Build (above), or unzip the built copy into a folder.
3. In a FigJam or Figma design file: **Menu → Plugins → Development → Import plugin from manifest…** and pick
   `integrations/figjam/manifest.json`.
4. Run it from **Plugins → Development → Resigna**. Choose the server (Resigna, Resigna Beta, or
   Local for `npm run dev`), sign in, approve the code in the browser, pick a project.

The server needs `RESIGNA_API_JWT_KEY` set (`modules/integrations/README.md`), or sign-in answers
"isn't ready for plugins yet".

## Publish (once, by the account owner)

1. figma.com → **Plugins → Manage plugins → Create new plugin** (FigJam). Figma gives an id.
2. Put that id in `manifest.json` (`"id"`), build, and import the manifest again.
3. **Publish** from the desktop app (Plugins → Development → Resigna → Publish). Figma reviews
   public plugins; publishing privately to an organization needs a paid Figma plan.
4. `networkAccess.allowedDomains` lists the GA and BA app hosts. Change it if the hosts change.

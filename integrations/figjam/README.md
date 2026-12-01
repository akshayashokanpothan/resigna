# Resigna for FigJam (Phase 7b)

A FigJam plugin that places a Resigna project on a board and keeps it up to date:

- each accepted **theme** becomes a section, plus a "Not in a theme yet" section;
- each accepted **observation** becomes a yellow sticky in every theme it belongs to;
- the **quotes** behind it become blue stickies under it, with the participant code and a link
  back to the source in Resigna. Quotes from people who withdrew consent, from sensitive sources,
  or that were dismissed never leave Resigna.

While the plugin is open it checks Resigna every 5 seconds and updates the board when something
changed. Resigna owns the words; people own the layout: stickies that are already on the board
stay where they were moved, a sticky someone deletes stays deleted (until **Put back removed
stickies**), and a copied sticky becomes an ordinary sticky. Moving stickies between sections and
writing back to Resigna come in 7c.

Resigna remembers which sticky is which (the `canvases` and `canvas_nodes` tables, migration
0024), so later phases can sync the other way.

## Build

```
npm run figjam:build     # integrations/figjam/dist/code.js + ui.html
npm run figjam:watch     # rebuild on change
```

`src/layout.ts` is the plan (what to add, change and remove, and where new stickies go) with no
Figma API, tested in `src/layout.test.ts`. `src/code.ts` applies it to the board. `src/ui.ts` is
the panel: sign-in, project picker and refresh, talking to `/api/v1` (`docs/api/v1.md`).

## Try it in Figma (development)

1. Install the **Figma desktop app** (plugins in development only run there).
2. Build (above), or unzip the built copy into a folder.
3. In a FigJam file: **Menu → Plugins → Development → Import plugin from manifest…** and pick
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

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

## Builds

- `npm run figjam:build`: the development build. The panel offers Resigna, Resigna Beta and
  Local; Beta and localhost are reachable only through `devAllowedDomains`, which Figma honours
  for plugins run from **Plugins → Development**.
- `npm run figjam:release`: the build published to Figma Community. Only Resigna (GA) is offered
  and the other hosts are not in the bundle. The manifest's `allowedDomains` lists only the GA app.

## Publish (by the Figma account owner)

Full guide: `docs/integrations/figma-publishing.md`. In short:

1. Figma desktop app → **Plugins → Development → New plugin…** (FigJam) to get an id, or
   publish the imported plugin and let Figma assign one. Put the id in `manifest.json`.
2. `npm run figjam:release`, then **Plugins → Manage plugins → Publish** from the desktop app.
   Figma needs two-factor authentication on the account.
3. Listing: icon 128 × 128, cover 1920 × 1080, support contact, and links to
   https://resigna.akshayashokanpothan.com/figjam (help) and /privacy (privacy policy).
4. After publishing, run `npm run figjam:build` again before testing on Beta.

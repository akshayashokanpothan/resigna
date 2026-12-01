# Publishing the Resigna FigJam plugin to Figma

1 December 2026. Covers the first public release of the 7b plugin (Resigna → FigJam, read-only
apart from saving the layout) and later updates. Steps marked **Akshay** need the Figma account
owner; everything else is already prepared in the repo or in project files
(`/mnt/project-files/phase7/figma-publish/`).

## Two ways to publish

|                      | Figma Community (public)                                                                                | Private to an organization              |
| -------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Who can install      | Anyone on Figma                                                                                         | Only members of your Figma organization |
| Figma plan           | Any plan that can publish (Starter included)                                                            | Organization or Enterprise plan (paid)  |
| Review by Figma      | Yes, before it goes live. No fixed time; reports range from a few days to several weeks                 | None                                    |
| Fits Resigna because | Researchers outside your org can find and install it; the roadmap's "done" test includes passing review | Only useful for an internal team        |

**Recommendation: Figma Community.** Private org publishing needs a paid Figma organization and
doesn't reach other researchers. You can keep testing your development copy either way.

## Before you start (Akshay)

1. **Figma account** you want the plugin listed under (it shows as the creator). A personal
   account is fine; you can publish as a team later.
2. **Two-factor authentication** on that account: figma.com → your avatar → Settings → Security
   → Two-factor authentication. Figma won't publish without it.
3. **Figma desktop app** (macOS or Windows). Publishing only works from the desktop app.
4. **A support contact**: an email address or a help link. The listing requires one.

## Step 1. Get the plugin id (Akshay, 2 minutes)

Figma assigns the id. Easiest way:

1. Desktop app, in any FigJam file: **Menu → Plugins → Development → New plugin…**
2. Choose **FigJam**, give it any name (for example "Resigna id"), pick the default template and
   save it to any folder.
3. Open the `manifest.json` Figma created in that folder and copy the value of `"id"` (a long
   number). Send it to Claude in the thread. It isn't a secret.
4. You can then delete that throwaway plugin folder and its entry under Plugins → Development.

Claude puts the id into `integrations/figjam/manifest.json` and rebuilds the release zip.
(Figma also offers a new id during the first publish, but getting it first keeps the repo and the
listing in step.)

## Step 2. Ship the public pages to GA (Akshay says "GA")

The listing links to two public pages that must be live before you submit:

- Help: https://resigna.akshayashokanpothan.com/figjam
- Privacy policy: https://resigna.akshayashokanpothan.com/privacy

They're in the same PR as the release build and the manifest change.

## Step 3. Import the release build (Akshay)

1. Unzip `resigna-figjam-plugin-release.zip` (from project files) into a new folder. Remove any
   older "Resigna" entries under **Plugins → Development** first, so the right copy runs.
2. **Plugins → Development → Import plugin from manifest…** and pick the unzipped
   `manifest.json`.
3. Run it once in a FigJam file: sign in, place a project, move a sticky, press Update now.
   The release build offers only Resigna (GA), with no server picker.

## Step 4. Publish (Akshay, about 10 minutes)

Desktop app: **Plugins → Manage plugins → Resigna → Publish** (or right-click the plugin under
Development → Publish). Fill in:

| Field             | What to enter                                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Name              | Resigna                                                                                                                                       |
| Tagline           | Bring research evidence into FigJam: themes, observations and quotes, linked back to the source.                                              |
| Description       | Copy from `figma-listing.md` (project files)                                                                                                  |
| Category          | Design tools (or Productivity if offered)                                                                                                     |
| Tags              | user research, ux research, affinity map, synthesis, research repository                                                                      |
| Icon              | `icon-128.png` (128 × 128)                                                                                                                    |
| Thumbnail / cover | `cover-1920x1080.png`                                                                                                                         |
| Carousel          | `carousel-1-board.png`, `carousel-2-pick-project.png`, `carousel-3-stays-up-to-date.png`                                                      |
| Playground file   | Skip (the plugin needs a Resigna account, so a playground adds nothing)                                                                       |
| Data security     | Optional, but recommended: answers are in `figma-listing.md`. Figma reviews it separately (up to about two weeks) and shows it on the listing |
| Publish to        | Community                                                                                                                                     |
| Publish as        | Yourself (or a team, if you made one)                                                                                                         |
| Support contact   | Your support email or https://resigna.akshayashokanpothan.com/figjam                                                                          |
| Network access    | Read-only, from the manifest: "Restricted" to app.resigna.akshayashokanpothan.com                                                             |
| Comments          | Allow                                                                                                                                         |

Press **Publish**. The plugin shows "In review" under Published, and Figma emails the decision.

## Step 5. While it's in review

- **Reviewers need to sign in.** Figma's form has no field for test credentials, so make sure
  sign-up works on GA (magic link) and the help page explains it. If Figma asks for a test
  account, Claude can set up a demo workspace with sample research.
- If Figma rejects it, the email says why. Send it to Claude; fixes go out as a new version.

## After approval

- Updates: **Plugins → Manage plugins → Resigna → Publish new version**, add release notes,
  Publish. Small updates normally go live without another full review, but Figma re-reviews
  material changes. 7c (two-way sync) is a material change, so expect a second review.
- Always run `npm run figjam:release` (not `figjam:build`) before publishing a version.
- Name, description, tags and images can be edited any time from the listing (Manage resource →
  Edit this page) without a new version.

## What was changed in the repo for this

- `manifest.json`: `allowedDomains` lists only the GA app; Beta and localhost moved to
  `devAllowedDomains`, which Figma allows only for plugins run from Development.
- `npm run figjam:release`: builds the plugin with only the Resigna (GA) server; the Beta and
  local hosts are not in the bundle. `npm run figjam:build` still offers all three for testing.
- Sign-in screen: says a free Resigna account is needed, with a "How this works" link to the help
  page (Figma requires the description to say a separate account is needed).
- Public `/figjam` and `/privacy` pages on the landing host (no sign-in).

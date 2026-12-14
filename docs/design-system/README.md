# Resigna design system — v1.0

The Resigna design system turns the brand kit (`Resigna_Claude_Handoff_Kit_v1.0`) and the product
vision (§13–15) into tokens and accessible components. The quality bar is IBM Carbon: semantic
tokens, every state covered, WCAG 2.2 AA, full keyboard support, and documentation.

- **Live reference:** `/design-system` in the app (open it from ⌘K → "Open design system reference").
- **Tokens:** `app/globals.css` (source of truth) and `shared/theme/*` (for JS).
- **Components:** `shared/components/*`.
- **Brand assets:** `public/brand/*`, `app/icon.png`, `app/apple-icon.png`, `app/favicon.ico`,
  `app/opengraph-image.png`, `app/twitter-image.png`, `app/manifest.ts`.

## Principles

1. **Calm, dark-first, evidence first.** Neutral layers; indigo only for actions, focus and signals.
2. **Borders before shadows.** Shadows are only for things that float (menus, dialogs, toasts).
3. **Every screen has loading, empty and error states.** Loading is a skeleton, never a spinner. When Resigna is making sense of research (AI synthesis, analysis, imports, reading a document), use the signal loader instead.
4. **Accessible by default.** AA contrast, visible focus, keyboard operable, correct semantics.
5. **Fast, quiet motion.** 150 / 200 / 300 ms, opacity and small translations, no bounce.
   `prefers-reduced-motion` is honoured globally.

## Tokens

Three tiers:

| Tier      | Example                             | Who uses it                        |
| --------- | ----------------------------------- | ---------------------------------- |
| Primitive | `--resigna-accent: #6E5CF6`         | Only `globals.css`                 |
| Semantic  | `--color-accent` → `bg-accent`      | Components, via Tailwind utilities |
| Component | `buttonVariants`, `controlVariants` | Pages and features                 |

Tailwind's default palette, radii and shadows are switched off, so `bg-blue-500` or `rounded-lg`
do not exist. Use the semantic utilities below.

### Colour

Contrast ratios are against the canvas `#0B0D12` unless noted.

| Utility                             | Value                 | Use                               | Contrast         |
| ----------------------------------- | --------------------- | --------------------------------- | ---------------- |
| `bg-canvas`                         | `#0B0D12`             | Page background                   |                  |
| `bg-surface`                        | `#11151C`             | Panels, cards, sidebar            |                  |
| `bg-surface-raised`                 | `#181D26`             | Menus, popovers, raised cards     |                  |
| `bg-layer-hover`                    | `#1C222C`             | Hover on any layer                |                  |
| `bg-layer-selected`                 | `#222936`             | Selected / pressed                |                  |
| `border-border`                     | `#262D39`             | Dividers, card edges (decorative) |                  |
| `border-border-strong`              | `#636D7E`             | Control outlines                  | 3.2:1+ (1.4.11)  |
| `text-fg`                           | `#F5F7FA`             | Primary text                      | 18.1:1           |
| `text-fg-secondary`                 | `#9AA5B1`             | Supporting text, labels           | 7.8:1            |
| `text-fg-muted`                     | `#6B7280`             | **Placeholder and disabled only** | 4.0:1            |
| `bg-accent`                         | `#6E5CF6`             | Primary action, signal            | white text 4.6:1 |
| `bg-accent-hover`                   | `#5E4DE8`             | Primary hover / pressed           | white text 6.0:1 |
| `text-accent-text`, `outline-focus` | `#8B7CFF`             | Links, accent copy, focus ring    | 6.0:1            |
| `bg-accent-subtle`                  | 14 % indigo           | Selected tags, suggestion tint    |                  |
| `success` / `warning`               | kit                   | Status (icon, dot, text)          | 8.5:1 / 9.1:1    |
| `danger` / `text-danger-text`       | `#EF4444` / `#F87171` | Error border / error copy         | 5.2:1 / 7.0:1    |
| `bg-danger-solid`                   | `#DC2626`             | Danger button                     | white text 4.8:1 |
| `info` / `text-info-text`           | `#3B82F6` / `#60A5FA` | Info border / info copy           | 5.3:1 / 7.6:1    |

#### Where we deviate from the kit, and why

The kit's values are kept as primitives. A few semantic roles use a derived step so every pairing
passes AA; each is listed here for brand review.

| Kit value                     | Problem                                     | Semantic role uses             |
| ----------------------------- | ------------------------------------------- | ------------------------------ |
| Accent hover `#7C6CFF`        | White text on it is 3.9:1 (fails AA)        | `#5E4DE8` (darker) for hover   |
| Accent `#6E5CF6` as text      | 4.2:1 on canvas, 3.6:1 on raised (fails AA) | `#8B7CFF` for links and focus  |
| Danger `#EF4444` behind white | White text on it is 3.8:1                   | `#DC2626` for danger buttons   |
| Danger / info as small text   | 4.5:1 on raised surfaces is borderline      | `#F87171` / `#60A5FA` for copy |
| Muted `#6B7280`               | 4.0:1, below AA for body text               | Placeholder and disabled only  |
| Border `#262D39`              | 1.4:1, too faint to outline a control       | `#636D7E` for control borders  |

### Typography

Inter for product UI, IBM Plex Mono for data, IDs and code (both via `next/font`). Fraunces is
marketing-only and never appears in the product.

| Utility           | Size / line | Weight    |
| ----------------- | ----------- | --------- |
| `type-display`    | 32 / 40     | 600       |
| `type-heading-lg` | 24 / 32     | 600       |
| `type-heading-md` | 20 / 28     | 600       |
| `type-heading-sm` | 16 / 24     | 600       |
| `type-body`       | 14 / 20     | 400       |
| `type-body-sm`    | 13 / 18     | 400       |
| `type-label`      | 12 / 16     | 500       |
| `type-caption`    | 12 / 16     | 400       |
| `type-overline`   | 11 / 16     | 600, caps |
| `type-code`       | 12 / 16     | Plex Mono |

### Radius, spacing, elevation, motion

- **Radius:** `rounded-control` 10 px (buttons, inputs), `rounded-card` 16 px, `rounded-dialog` 20 px,
  `rounded-pill`; `rounded-sm` 6 px and `rounded-xs` 4 px for small parts (checkbox, kbd, tooltip).
- **Spacing:** 4 px grid; preferred steps 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96.
- **Elevation:** `shadow-raised` (1 px) and `shadow-overlay` (menus, dialogs, toasts).
- **Motion:** `duration-fast` 150 ms (default for every `transition-*`), `duration-standard` 200 ms,
  `duration-slow` 300 ms; easings `ease-standard`, `ease-entrance`, `ease-exit`. Framer Motion
  variants live in `shared/theme/motion.ts`.
- **Focus:** `focus-ring` (2 px `#8B7CFF`, 2 px offset) or `focus-ring-inset` inside lists.

## Components

| Component                                       | File                                                                      | States covered                                                                                           | Keyboard / a11y                                                                                                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Button                                          | `Button.tsx`                                                              | primary, secondary, tertiary, ghost, danger × default, hover, active, focus, pending, disabled; sm/md/lg | Native button; `type="button"` default; pending sets `aria-busy`                                                                                                               |
| IconButton                                      | `IconButton.tsx`                                                          | ghost, secondary, primary, selected, disabled                                                            | Required `label` → `aria-label` and tooltip                                                                                                                                    |
| Field + Input/Textarea/Select                   | `Field.tsx`, `Input.tsx`                                                  | default, hover, focus, invalid, disabled, read-only, with icon                                           | Label, helper and error wired with `htmlFor`, `aria-describedby`, `aria-invalid`                                                                                               |
| DateInput, TimeInput, DateTimeInput             | `DateInput.tsx`, `TimeInput.tsx`, `DateTimeInput.tsx`, `picker-parts.tsx` | typed or picked, light and dark, keyboard (arrows, PageUp/Down, Enter, Esc)                              | Native input stays for typing and forms; the browser's own picker is hidden because it ignores the theme. Never use a bare `type="date"`, `"time"` or `"datetime-local"` input |
| Checkbox, Radio, Switch                         | `Choice.tsx`                                                              | checked, unchecked, mixed, disabled, hover, focus                                                        | Native inputs; RadioGroup is a fieldset; Switch is `role="switch"`                                                                                                             |
| Badge, Tag                                      | `Badge.tsx`                                                               | 6 tones, dot; tag toggle, selected, removable, disabled                                                  | Filter tags are `aria-pressed` toggles; remove buttons are named                                                                                                               |
| Card                                            | `Card.tsx`                                                                | surface, raised, interactive, selected                                                                   | Put a real link/button inside; no clickable divs                                                                                                                               |
| Tabs                                            | `Tabs.tsx`                                                                | underline and pill; toolbar; selected, hover, focus, disabled, count                                     | ←/→, Home/End; roving tabindex; labelled panel                                                                                                                                 |
| PropertyPanel                                   | `PropertyPanel.tsx`                                                       | group, row, stat                                                                                         | `aside` with a label; values in a `dl`                                                                                                                                         |
| Menu                                            | `Menu.tsx`                                                                | items with icons, shortcut, disabled, destructive, header                                                | Enter/Space/↓/↑ open, ↑/↓ move, Home/End, Escape returns focus                                                                                                                 |
| Tooltip                                         | `Tooltip.tsx`                                                             | hover (400 ms), focus (instant)                                                                          | Escape dismisses; portal, so it is never clipped                                                                                                                               |
| Dialog                                          | `Dialog.tsx`                                                              | sm/md/lg                                                                                                 | Focus trap, Escape, returns focus, `aria-modal`, labelled and described                                                                                                        |
| Notification                                    | `Notification.tsx`                                                        | info, success, warning, danger, with action, dismissible                                                 | `role="alert"` for warning/danger, `role="status"` otherwise                                                                                                                   |
| Toast                                           | `providers/ToastProvider.tsx`                                             | success, error, warning, info, with action                                                               | Call through `shared/utils/toast.ts`                                                                                                                                           |
| Avatar, Kbd, Logo, LogoSymbol                   | `Avatar.tsx`, `Kbd.tsx`, `Logo.tsx`                                       | sizes, full-colour and mono logo                                                                         | Logo is `role="img"` named "Resigna"; decorative symbol is hidden                                                                                                              |
| Skeleton, LoadingState                          | `Skeleton.tsx`, `LoadingState.tsx`                                        | line, row, card                                                                                          | Loading regions are `role="status"` with a visually hidden label                                                                                                               |
| SignalLoader                                    | `SignalLoader.tsx`                                                        | story (3.2 s), short (1 s); inline 20, standard 48, large 96 px; `animated={false}` static               | `role="status"` with a visible or hidden label; `decorative` inside an existing status; reduced motion shows the static mark                                                   |
| EmptyState                                      | `EmptyState.tsx`                                                          | page (illustration) and compact (icon)                                                                   | Heading + description + next action                                                                                                                                            |
| ErrorPage, NotFound, NetworkError, Unauthorized | `ErrorPage.tsx`                                                           | with illustration, retry, extra action                                                                   | `role="alert"`                                                                                                                                                                 |
| Illustration                                    | `Illustration.tsx`                                                        | 17 kit illustrations                                                                                     | Always decorative (`alt=""`)                                                                                                                                                   |
| PageHeader                                      | `PageHeader.tsx`                                                          | eyebrow, meta badges, actions                                                                            | One `h1` per page                                                                                                                                                              |

## Brand assets

The assets were imported once from the kit. What changed on the way in:

- **Logos** (`public/brand/logo/*.svg`): C2PA metadata removed; geometry untouched. In the app the
  logo is rendered inline by `Logo` / `LogoSymbol` with the same node coordinates so the wordmark
  uses the loaded Inter (an `<img>` SVG can't load web fonts).
- **Illustrations** (`public/brand/illustrations/{empty,error,loading}`): the 1200 × 800 boards were
  cropped to the artwork (viewBox `300 160 600 460`) and their background and baked-in captions were
  removed, so pages supply their own copy. The kit calls these "v1 concepts".
- **Icons:** favicon (16/32/48 ICO), `icon.png` 32, `apple-icon.png` 180, PWA 192/512 and maskable
  512 from `02_App_Icons` (dark variant). Social images from `04_Social_Previews`.
- **Pattern:** `research-grid-pattern.svg` behind the sign-in and sign-up pages, faded at the edges.

### Signal loader: From Fragments to Signal

Resigna's loading animation tells the product's story in about three seconds: scattered
**fragments** of research appear, **gather** into one space, **connect**, the two signal nodes
light up (**signal**), and the approved mark resolves (**clarity**). It uses the logo's own
geometry (`LOGO_NODES`, `LOGO_EDGES` from `Logo.tsx`) and never alters it: the resting,
un-animated state is the mark itself, which is what reduced-motion users see.

- `story` for research work: AI synthesis, analysis, imports, document processing.
- `short` for general loading and the inline size.
- Long waits: the story plays once, then a pulse travels the mark every 2.8 s. It never restarts.
- Use a context-specific label ("Finding the signal…", "Reading the text…"), not rotating phrases.
- Page and list loading stays a skeleton shaped like the content.

**App splash** (`AppSplash.tsx`, in the (auth) and (shell) layouts): on a full page load or
browser reload, a server-rendered overlay covers the page from first paint. The first load in
a browser session plays the name story (~5 s, tap to skip); later reloads show Signal trace
only until the app is ready (at least 0.45 s). In-app navigation never shows it, and automated
browsers (`navigator.webdriver`) skip it so tests are unaffected.

**Signal trace** (`SignalTrace.tsx`), the monochrome loader for reloads, pending buttons and
app loading: the mark sits faint while one bright stroke travels the R (up the stem, over the
bowl, down the leg) and each dot flares as it passes. Single colour (`currentColor`), 1.5 s
linear loop, sizes sm 16 / md 24 / lg 48 or `inherit`. `Button` shows it automatically while
`isLoading`. Reduced motion shows the still mark.

**Name story** (`NameStory.tsx`), the start-up screen (`app/loading.tsx`), about 3.8 s:
letters drift in as scattered fragments and settle into RESEARCH, SIGNAL and DESIGN on one guide
line; a scan line passes and SIGN, the signal hidden in both Signal and Design, lights up with
threads of light between them; RE drops, Design's SIGN rises into Signal's and the rest dissolves;
a glint runs across RESIGNA, which blooms into the lockup as a ring pulses out and the mark
plays the short signal loader. Reduced motion shows only the lockup.

## Layout (Linear-style, since 30 Nov 2026)

Pages use the full width of the content panel. There are no centred `max-w-*` page wrappers and
no big page headers.

- **Shell:** the sidebar sits on the canvas with no border. The page floats beside it in one
  rounded panel (`bg-surface`, 8 px from the window edge).
- **Header bar:** an `h-11` bar at the top of the panel holds the breadcrumbs, which come from
  the route, on the left. A page puts its actions on the right with `<PageActions>` from
  `@/modules/shell`. Use small ghost buttons, or icon buttons for edit and delete.
- **View tabs:** use `<Tabs variant="pill">` directly under the header bar, with
  `listClassName="px-4"`. Put a tab's primary action in its `toolbar`.
- **Lists:** rows are 44 px (`h-11`) and edge to edge, with a bottom border. The icon is 15 px
  with no box, the title is 13 px medium, and meta sits right-aligned in fixed-width columns.
  Column headings are an `h-8` row.
- **Detail pages:** the main column centres its content at `max-w-3xl` with `px-6 lg:px-12`.
  `PropertyPanel`, `PropertyGroup`, `PropertyRow` and `PropertyStat` (`PropertyPanel.tsx`) form
  a 320 px right column from `xl` up. Below `xl`, show the key properties inline under the title.
- **Type scale in dense UI:** use 13 px (`text-[13px]`) for rows, nav and properties, and 12 px
  (`text-xs`) for meta.

## Navigation

The sidebar follows the vision's information architecture (§12).

- **Top:** a workspace menu (account, Settings, Design system, Sign out), with search (⌘K) and
  New project beside it.
- **Nav:** Home, R-Agent and Research come first, then a "Workspace" section with Projects and Artifacts. Participants and Insights live inside each
  project, and knowledge search is the Research page, so there are no placeholder items.
- **"Your projects":** recent projects, each expanding to Studies, Sources, Participants and
  Insights.
- **Bottom:** Settings, and the collapse button.

The sidebar collapses to icons (with tooltips) and starts collapsed below 768 px.

## Not in v1.0

- A light theme. The brand is dark-first; tokens are semantic, so a light theme is a new set of
  values in `globals.css`, not a component change.
- Data table, combobox, date picker, drawer, pagination and progress bar. Add them when the first
  feature needs them, following the patterns here.
- Domain components from the handoff guide (evidence card, insight card, citation). They belong
  with the Knowledge Model UI in a later phase.

## Light theme and Appearance setting

Resigna has two themes, Dark (the original) and Light, and an Appearance choice in Settings → Preferences: **Light / Dark / System**. System follows the OS and updates live.

- **How it works.** `next-themes` writes `data-theme="light|dark"` on `<html>` from an inline script before first paint, so there is no flash. Light overrides only the brand primitives (`--resigna-*`) in `app/globals.css`; every semantic token and component follows, so components need no theme branches. Values that are not plain colours (scrims, tints, shadows, status copy, the grid pattern) are primitives too.
- **Persistence.** The choice is kept in localStorage (`resigna-theme`) for the first paint and saved on the account (Supabase user metadata `theme`), so it follows the person across devices. `ThemeSync` in the app shell applies the account's choice on a device that differs. No migration. Default is Dark.
- **Scoped themes.** `data-theme` also works on any element (the Appearance previews use it).
- **Art.** Illustrations have a `.light.svg` copy (same shapes, light colours); `<Illustration>` renders both and CSS shows the active one. The research grid has a light variant. The logo follows the tokens, so the full-colour mark inks dark on light.
- **Contrast (WCAG 2.2 AA).** `shared/theme/contrast.test.ts` reads the primitives and checks both themes: body and secondary text ≥ 4.5:1 on canvas, surface and raised; accent and status copy ≥ 4.5:1 on every layer; control borders ≥ 3:1 (1.4.11); white on accent and danger buttons ≥ 4.5:1. Light values: canvas #F3F5F8, surface #FFFFFF, text #11151C / #465162, accent #5A49E6 (text #4F3FD6), border-strong #7A8394, status copy #166534 / #8A4B08 / #B91C1C / #1D4ED8.
- **Not themed.** The print/PDF "paper" mode keeps its own light colours. The browser address-bar colour follows the OS, not the in-app choice.

# Workbench review, 2026-12-21: modules, hierarchy, full UI audit

Five reviews of the running app (kitchen niche, default layout, fresh browser profile, Playwright), run report-only, with no word limit:

| Report | Lens | Findings |
| --- | --- | --- |
| [modules.md](modules.md) | The app as modules: code and screen as they are, diagnosis, proposed structure, migration | map and 13 steps |
| [design.md](design.md) | `emil-design-eng` and `frontend-design`: visual hierarchy, components, motion | 45 |
| [engineering.md](engineering.md) | `frontend-ui-engineering`: architecture, state, a11y, performance; tsc and build | 12 + 28 low + 3 info |
| [guidelines.md](guidelines.md) | `web-design-guidelines`: every rule on every file | 149 |
| [break-ui.md](break-ui.md) | `break-ui`: worst-case data, light, dark, 1100 px, 200 % zoom | 33 |

That's about 270 findings in all, with overlap between reports. Screenshot paths in the reports (`<scratch>/…`) point to the run's scratch folder and aren't kept.

## Verdict

The app has the right parts, but they have no edges. Every part reads and writes one store (`store.tsx`, 45 members), and that store also holds the dockview API and a ref to the 3D view's `fit()`. As a result:

- forms (Inputs, Variants) open tiles through dockview;
- the toolbar calls the 3D view through a ref;
- the 3D view produces the element list and the property reader, so closing its tab empties Elements and Properties;
- Compare runs a second build pipeline.

The screen mirrors the code. At 1440 px it's five columns of equal weight:

| Region | Width |
| --- | --- |
| Rail | 232 |
| Left panel | 320 |
| 3D | 285 |
| 16 tabs | 263 |
| Properties | 340 |

The model and drawings get 38 % of the width. Inputs is third of four sections and shows no field on first load. The selection count, build progress, checks and "decided design" each appear in three to five places.

The look itself is committed: paper, Archivo, the rationed Swiss red, the help storyboards. The generic part is the composition, not the tokens.

## Target structure

A thin shell and domain modules, each owning one slice of state and one region of the screen. Each exposes one hook as its contract. Only the shell touches dockview.

```mermaid
flowchart LR
  Project --> Design -- values --> Build -- result --> Model -- model --> Views
  Build -- result --> Outcome -- help id --> Help
  Design -- "open(items)" --> Compare
  Compare -- "load()" --> Design
  Compare -- "buildOnce()" --> Build
  Model -- guids --> Link
  Views <-- "select, hover" --> Link
  Inspect <--> Link
  Integrations <--> Link
```

| Module | Owns | Contract | On screen |
| --- | --- | --- | --- |
| Shell | route, theme, side widths, dock | `useShell()`, `useWorkspace().show / reset / mode` | frame, workspace bar |
| Project | project list, current project, model file | `useProject()` | collapsed rail or a project menu |
| Design | values, decided design, variants, "changed since" | `useDesign()` | left column: variant bar, then Inputs at full height |
| Build | result, building, error; `buildOnce()` | `useBuild()` | loading line, one error banner |
| Model + Link | elements, IFC loading, property reader; selection, hover, visibility | `useModel()`, `useSelection()`, `useHover()`, `useVisibility()` | none |
| Views | camera, zoom, the sheet shown | register with the shell | centre: 3D and Drawings, Sheets below |
| Inspect | filter, tree expansion | reads Model + Link | right column: model tree over Properties |
| Outcome | a selector over the result | `useOutcome()` | title block in the header; Outcome view |
| Compare | items, column results, shared camera | `useCompare().open / remove / clear` | a mode that takes over the centre |
| Help, Integrations | tooltips and modals; Bonsai, Tools, Dev | `<HelpTip id>`; read Model + Link | modal; Model menu; Tools pages |

The target screen at 1440:

| Region | Width |
| --- | --- |
| Rail (collapsed) | 52 |
| Design | 300 |
| Centre | about 800 |
| Inspect | 280 |

The centre holds 3D and Drawings side by side, with Sheets and Outcome as a strip below, on a darker ground. Checks, cost and sheet count go into a drawing-sheet title block. Compare becomes a mode with "Design | Compare (n)".

What not to do:

- no Redux, event bus, plugin system or router library;
- keep dockview for the centre only;
- don't rewrite the views;
- don't change `build.py` or the BuildResult;
- keep the look.

## Plan

### First: six problems that don't wait for the migration

| # | Problem | Source | Status |
| --- | --- | --- | --- |
| P1 | With many variants the Variants section pushes Inputs and Elements to 1 px and Compare out of reach | B 1, 9, 22 | done 2026-12-22 |
| P2 | One non-ISO version date crashes the app; one invalid file blanks the whole list | B 2, 21 · E 2.5, L21 | done 2026-12-22 |
| P3 | Loading a variant, version, the decided design or "Use these inputs" discards unsaved inputs without undo | G 2 · E L9 | done 2026-12-22 |
| P4 | Compare: a failed first column hides all differences; a failed column says "Building…" forever and hides the reason | B 3, 4, 5 | done 2026-12-22 |
| P5 | Concurrent saves can lose versions or corrupt a variant file; concurrent creates overwrite | E 2.4 | done 2026-12-22 |
| P6 | Every change re-renders about 585 components (the Blender poll every 5 s, each selection click) | E 2.2 | done 2026-12-22 (poll fixed; the rest with step 5) |

### Then: the migration, one shippable step at a time

All 13 steps done on 2026-12-22, each its own commit. Measured at 1440 × 900: the model and drawings went from 38 % to 52 % of the width, from 0 to 12 inputs visible on first load, from 17 tabs to 4, and from 591 to 89 re-renders per selection click (585 to 2 while idle). The findings left after the migration were worked through the same day in six batches (SPEC change log, "Review leftovers"): accessibility and correctness; the 3D fit (the niche now fills about 80 % of a maximized tile, 25 % before), the selection's look and Compare's views; cancelling abandoned builds on the server and two builds at a time; four type tokens and the motion details; the bundle (0.7 MB up front, 5 MB before); lint and tests (17 unit tests). The last small items followed the same day: hover only for fine pointers (D C4), the tile tool pills in one place, bottom right, Fit first (D B6), a "2 more tiles · Esc to restore" note on a maximized tile with Escape restoring (D C6), a spacing scale (E L28), the table link column named in the Python table schema (E L27), variant values validated against the project's inputs (E L21), and summary values sent as numbers and formatted by the app. Nothing from the review is open; Safari and Firefox are untested.

Steps 1 to 6 are code only and invisible on screen, and they make steps 7 to 12 cheap. Steps 7 and 9 alone fix most of the "patch of tiles" impression. Each step updates [SPEC.md](../../SPEC.md) in the same commit.

| Step | What | Status |
| --- | --- | --- |
| 1 | Split the store into Project, Design, Build, Model, Link, Compare and Prefs providers; keep `useStore()` as a facade; one storage helper | done 2026-12-22 (`src/state/`; Model and Link are one provider, hover in its own context) |
| 2 | Take `dock` and `viewRef` out of state: `useWorkspace().show()`, `useCompare().open()` | done 2026-12-22 (`openCompare`, `fit3d`) |
| 3 | One build pipeline: `buildOnce()`, used by Compare | done 2026-12-22 |
| 4 | Model owns model loading; Elements and Properties work with the 3D tab closed | done 2026-12-22 |
| 5 | Files into `src/modules/*`, components on their module hooks, facade deleted | done 2026-12-22 (renders: idle 585 → 2, selection 591 → 89) |
| 6 | View registry replaces `viewsFor` and the toolbar icon map | done 2026-12-22 |
| 7 | Left column = Design: variant bar and Inputs at full height | done 2026-12-22 (12 fields visible on first load) |
| 8 | Right column = Inspect: model tree with visibility over Properties | done 2026-12-22 |
| 9 | One Drawings view and one Sheets view with pickers; 17 tabs become 4 | done 2026-12-22 |
| 10 | Outcome view and title block; each fact shown once | done 2026-12-22 (title block, ground, status de-duplicated; the Checks view stays the outcome detail) |
| 11 | Compare as a mode | done 2026-12-22 |
| 12 | Toolbar down to Views, Layout, Model ▾; rail for projects; Blender poll only while shown | done 2026-12-22 (workspace 38 % → 52 % of the width) |
| 13 | Back end: split `routes.ts` by concern, no API change | done 2026-12-22 (also L22 Host check, L23 cache-hit time) |

## Findings by module

The full list, with file:line for each finding, is in the reports. This index groups the ones that change something under the module that would own the fix. Sources: D design, E engineering, G guidelines, B break-ui, M modules.

**Shell and layout**

- Model and drawings get 38 % of the width; there's no small-screen layout (D A1, E 2.10).
- Figure and ground don't separate: 1.05:1 between frame and panels, worse in dark (D A2, B9).
- 149 px of chrome, and three switches per side panel (D A3).
- The toolbar acts on four scopes and wraps at 1100 px (D A4, B 25).
- The type scale has six sizes 1 px apart (D A10).
- The rail is a permanent column (D A14).
- Motion: easing, a blanket reduced-motion rule, press feedback (D C2 to C8).
- The JS is one 4.96 MB chunk (E 2.9).
- At 200 % zoom the chrome takes 305 of 500 px (B 23, 24).

**Store and architecture**

- The single context re-renders everything (E 2.2).
- No module boundaries (E 2.3, M 1.5).
- No lint and no tests (E 2.11).
- Scattered localStorage (E L5).

**Design (Inputs, Variants)**

- Inputs is buried (M 2, D A6).
- Loading discards unsaved inputs (G 2, P3).
- Variant rows have small targets and a delete next to expand (D B2, G 14).
- Live regions fire on every keystroke (E 2.8).
- "Shelves" labels both the sub-project and the group (D B3).
- Raw choice keys; "bo ×" from "box"; "null to 40" (G 7, 8, B 13, 15).
- Undo of a reset forgets the variant (E L9).
- Panel state survives a project switch (E L8).
- Stale ticks, and the seventh tick drops the first (B 10, 11, E L17).
- "Compare all" ignores the limit of six (B 12).
- Long German labels and names clip (B 14, 16, 17).

**Build and variants back end**

- Concurrent saves (E 2.4, P5).
- One invalid file blanks the list (E 2.5, B 21, P2).
- Cancelled builds keep running in Python (E 2.7).
- The loading line flickers (E L6).
- Pruning can delete a build that is about to be used (E L23).
- Values aren't validated against the params (E L21).
- Results land in the wrong project after a switch (E L10).
- No Host or Origin check (E L22).

**Model and Link**

- Elements and Properties depend on the 3D tab (E 2.1).
- Selection either floods with red or can't be found (D A11).
- Raw floats in IFC properties (G 3).
- Stale GlobalIds stay in the selection (E L7).

**Views**

- 16 tabs in one group (D A7).
- Tables can't be read at 263 px (D A8).
- The focused dock tab is invisible (G 1).
- Drawing keyboard focus and pan; the sticky header covers focused rows (G 5, 6).
- The fit uses the sphere, not the box (D A12).
- Tool pills differ between tiles (D B6).
- Saved layouts keep stale views (E L20).

**Inspect**

- 340 px for an empty state (D A13).
- The count is shown three times (D A15).
- Elements: no empty message, no virtualization (G 15).
- Names cut without a title (B 30).

**Outcome**

- The verdict is set as footnotes; proposal: title block (D A5).
- The error banner is 3.87:1 (G 4).
- Checks appear in four places (M).
- "1 issues"; ": 3-Schicht…"; "(geschätzt, )" (B 26, 28).

**Compare**

- A cramped tab instead of a mode; rows don't line up (D A9, B 6 to 8, 20).
- A failed first column (P4).
- Uncapped WebGL contexts (E 2.6).
- The camera never refits (E 2.12).
- The cache isn't invalidated when the code changes (E L26).
- Minis keep their IFC models open (E L25).
- No keyboard; the theme flip is ignored (G 9, 10).

**Help and integrations**

- The tooltip reopens after the modal closes and blocks the tab bar (D B1).
- No skip delay on tooltips (D C1).
- CADCraft status is fetched once (E L4).
- The Dev panel stops after 200 calls (E L3).
- The Bonsai message timer (E L16).
- The rail initial breaks on an emoji (B 29).

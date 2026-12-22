# workbench: spec

Stand: 2026-12-19. Update this file in the same commit as every change to the app (docs/03_CONVENTIONS.md section 5). Decisions behind it: [01_DECISIONS.md](../../docs/01_DECISIONS.md) section D.

## 1. Purpose

One app for the whole lab, not one per project: the same viewer, drawings, tables and (later) rendering serve furniture, interiors and architecture. A project joins by having an IFC (viewer only) or by implementing the workbench interface in its `build.py` (parametric). The niche shelving is the first parametric project because it already produced everything the app shows from one script.

## 2. Screens and layout

One page in a fixed frame the height of the window. Nothing scrolls except the contents of a window.

1. **Rail** (left, 232 px, collapsible to 52 px; remembered): the name "workbench", the projects in two groups, **Parametric** and **Models**, each with its title and the first sentence of its README status line. The current project has a red rule on its left edge. At the foot: theme (light, dark, follow the system) and the version.
2. **Header**: the project's name (Archivo 760 at 125 % width, as Locus's statement) and its subtitle (the README H1 after the colon). On the right, for a parametric project, the build's summary: checks, sag, bracket droop, cost, board. A failing value is red with a red dot. A thin red line along the top runs while a build is under way. Each summary value with an explanation shows a small "?" and is a button: hover or focus shows a **tooltip** (one or two sentences: what the number means and its limit) with **More…**; More… or a click opens the **help modal** (section 2a).
3. **Toolbar**, always in this order: the left side panel's switch (Inputs, or Elements for a model) | Views (menu: the workspace views, ticked when open; picking one opens it or brings it to the front), Reset layout | Fit 3D, Rebuild (parametric) or the model choice (a model-only project with several IFCs), IFC download | at the right end the selection count with × (only while something is selected) and the right side panel's switch (Properties). Each switch sits on the side of its panel.
4. **Body**: three columns.
   - **Left side panel** (outside the tiles): parametric: "Inputs and elements", collapsible sections: Sub-projects (when the project has them: a checkbox per sub-project shows or hides it in 3D and the drawings, its name selects all its elements, with its element count), Inputs (headed by sub-project, then by group), Elements; model only: the element list. Input groups collapse too (a closed group shows how many of its inputs changed).
   - **Workspace** in the middle: only the 3D view, the drawings and the tables, as docking windows (dockview): drag a tab to split, stack or float it; drag the gaps to resize. It starts with **two tiles**: the 3D view, and beside it the drawings, the tables, Checks and the project's saved images as tabs (a model-only project: the 3D view, and its images if any). Every tile has a **full-screen** button at the right of its tab bar (or double-click a tab): the tile fills the workspace, the side panels stay; the same button restores the tiles. The arrangement is kept per project in the browser (`workbench.layout.<project>.v2`); Reset layout restores the default.
   - **Right side panel**: Properties, as key-value tables.
   - A side panel is hidden with its × or its toolbar switch and then leaves a 30 px strip with its icon and name, which reopens it. Its inner edge drags to resize it (220 to 640 px; double-click: back to the default width). Visibility, widths and closed sections are kept in the browser.
5. **Status bar**: the build id and the lab's model check (`IFC4: 0 issues, 39 triangulated, 0 failed`), or for a model the file and the number of elements with geometry; on the right the element under the pointer and the selection count. A build error replaces the left side, in red.
6. **Dev Panel** (development only): Alt+Shift+D opens it on the right, 440 px. Every back-end call, newest first, with status and duration; a click shows the answer's JSON. Quieter than the page.
7. The frame is pinned to the window (`position: fixed`); nothing inside a panel can scroll the page.

### 2c. Variants and Compare

**Variants** (a section of the left panel, above Inputs) are named sets of input values, saved as JSON files in the project: `projects/<id>/variants/<variant>.json`, tracked by git, so they are versioned twice: in the app, each save appends a numbered version with a note (nothing is overwritten), and in git, once committed. A file holds `name`, `notes` and `versions: [{v, at, message, values}]`, with every input's value (not only the changed ones, so a later change of a default doesn't change an old version). Models are never saved: any version is built again from its values (decision B1).

- The section says where the inputs came from ("Inputs from Corner with a door v2", "· changed since"). **Save version** appends the next version of that variant (only if something changed); **Save as variant…** asks for a name and a note and starts a new file at v1.
- Click a variant's name to load its latest version, or open its version list (v1, v2, … with note and time) and click one to load it. Loaded values go into the inputs and everything rebuilds; editing them doesn't touch the file until you save. Values for inputs that no longer exist are dropped; new inputs take their default.
- Tick up to six entries (Current inputs, Decided design, any variant's latest, or any single version) and press **Compare**.
- Delete asks first; a committed variant stays in git's history.

**Compare** (a workspace view, also in Views) shows the ticked entries side by side, one column each: a 3D view, the build's summary values (bold where they differ from the first column, red when a check fails) and **Use these inputs**. All 3D views share one camera: orbit, pan or zoom one and the others follow; Fit, Front and Top set them all. Hidden sub-projects stay hidden in every column. Under the columns, **Inputs that differ** lists only the inputs whose values aren't the same everywhere. Each column is a normal build, cached by the back end, so comparing again is instant.

**Compare all** next to a choice input (for example the corner option) builds every choice with the other inputs as they are, without saving anything.

### 2a. Help modal

Opened from a summary value ("?" and the value are a button; hover or focus shows the tooltip sentence with **More…**). From top to bottom: the title and the tooltip's sentence; a **concept storyboard**; then **In one sentence**, **How it works**, **Why it matters**, and beside them **Words** (every technical term explained plainly) and **In this build** (the numbers, with pass/fail dots). Escape, the × or the backdrop closes it. Rendered in a portal at the page root.

The storyboards explain the idea, not the project: five frames, one step each, with a generic example (a slice of shelf on one bracket, a plank between two supports, five parts on one sheet). They're drawn in the manner of an architect's concept diagram (developer, 2026-12-20: "in the style of BIG's diagrams"): plain axonometric blocks in line work, one red accent for what changes, a big step number, one bold word and one sentence per frame. They never repeat what the tiles show (3D, drawings, tables). Engine: `viewer/iso.ts` (isometric SVG: boxes, bent planks, ghosts, arrows, text, sorted back to front, coloured by CSS classes so it follows the theme); content: `viewer/concepts.ts`. Only a few numbers come from the build (the limit, this build's value, the cost shares).

| Help id | Storyboard frames |
| --- | --- |
| `checks` | Simplify · Worst load · Calculate · Compare · Redesign |
| `bracket-droop` (header: "Shelf front drop") | Bracket · Load · Droop · Thickness (8× stiffer when twice as thick) · Limit |
| `lid` (header: "Lid bend, person") | Span · Bend · Four edges · Grain · Limit |
| `cost` | Quantities · Round up (72 screws, a pack of 100) · × Price · Certainty · Sum (abstract blocks by kind: board, brackets, fittings, oil, frame) |
| `board` (header: "Board sheets") | Parts · Sort · Rip · First fit · Offcut |

**Adding one:** give the summary item a `help` id in `build.py`, add the entry to the result's `help` (`title`, `short`, `sections`, `words`, `rows`, `diagram.kind`), and a storyboard for a new kind in `viewer/concepts.ts`.

### 2b. Bonsai link and Tools pages

**Toolbar, group Bonsai** (after the model group): a dot (green when Blender's MCP add-on server answers on localhost:9876, polled every 5 s by a TCP connect that sends nothing), **Open in Bonsai** (loads the model the app shows into Bonsai, `bim.load_project`, replacing what it had open; for a parametric project the current build), **To Bonsai** (selects the app's selection in Bonsai by GlobalId), **From Bonsai** (takes Bonsai's selection into the app). Disabled with the reason while Blender is closed. A short message after each action.

How: the back end runs `uv run python -m lab.blender_mcp`, the lab's client for the same pinned MCP server Claude Code uses (mcp-for-blender 2.2.7, telemetry off, localhost: decisions C1 to C4), with one of four fixed scripts (`src/blender.ts`: info, open, selection, select); paths and GlobalIds are checked and passed as JSON literals. No code from a request reaches Blender. Edits made in Bonsai don't flow back into `build.py` (decision B1); that round trip is open item 1.

**Rail, group Tools:** "Blender and Bonsai" and "CADCraft" (`#/tools/<id>`) open a page instead of a project: live status (with what to do when it's not connected), a flat diagram of how Claude Code, the MCP server, the add-on, Bonsai, the build and the app connect (the app's path in red), the steps for going to Bonsai and back, and the setup notes of `docs/02_SETUP.md` (section 4 or 5) rendered from the file (`GET /api/docs/setup`, read only).

### Views

| View | What it shows | Selection |
| --- | --- | --- |
| Inputs (left panel) | The project's inputs, grouped as in `build.py`, with units and limits. A changed input has a red dot and a "decided: …" link back. "Decided values" resets all. Typing rebuilds 300 ms after the last change; an out-of-range value is marked and not sent | – |
| 3D | The IFC via web-ifc and three.js, with thin edges. Drag orbits, right-drag pans, wheel zooms. Fit, Front, Side, Top. The model is fitted to the tile (whichever of its two view angles is narrower) and refitted when the tile changes size, until you move the camera; then the camera stays put, also between builds | Click picks, Shift adds, a click on empty space clears; the element under the pointer is tinted |
| Drawings | The build's SVGs: front elevation, a section through the first bracket, the cutting plan. Wheel zooms at the pointer, drag pans, double-click fits; the zoom is kept across rebuilds that don't change the sheet's extent | Click picks, Shift adds; pieces on the cutting plan are linked to their shelf |
| Tables | Cut list, Shopping list (with links to the shops), Positions | A row stands for its elements: click selects them, Shift adds; rows of selected elements are marked |
| Checks | Every check of the build (kitchen niche: shelf sag, bracket, bench lid, each with the rejected or alternative options "for comparison"), the lab's model check, the assumptions to confirm | As tables |
| Images | A picture or drawing export saved in the project's `images/` or `drawings/`: PDF in the browser's viewer, images fitted to the tile. Tab name: the file name and its type | – |
| Properties (right panel) | Key-value tables, one per group: Element (class, tag, material, size, position from the build), Product (maker, what to ask for, shop, price and how sure), IFC attributes, then every property set and quantity set read from the IFC. Several selected: count by class and a list to narrow down | – |
| Elements (left panel) | Every element by class, with a filter. A class heading selects the whole class. A selection made elsewhere scrolls the list (only the list) to it | Click, Shift adds; hover tints it in 3D |

### Rules

1. **One meaning, one colour.** Swiss red (`--hi`) only for: where you are (current project, active tab of the focused window), the selection, failing values, the loading line. Green only for a passing check's dot. Everything else is ink, muted ink and lines on warm paper.
2. **The selection is GlobalIds**, shared by every view. Escape clears it (not while typing or in a menu).
3. **Numbers**: tabular figures, right-aligned, no thousands separator (mm read better as 1650), units in the column header.
4. Text from the build (labels, notes, assumptions) is shown as the Python wrote it; the app does not rephrase engineering.
5. Icon-only controls have a tooltip; disabled buttons say why in their title.
6. With reduced motion, the loading line stands still and pop-ups appear at once.

## 3. Look

Taken from the Locus portfolio (`locus-mono/app/app.css`): the same tokens (`--bg` #f3efe6, `--fg` #1a1918, `--muted`, `--line`, `--tile`, `--hi` #d0202e; dark: #151413, #ece6da, `--hi` #ff4a55), one family (Archivo variable, self-hosted through `@fontsource-variable`), the theme from the system unless chosen (`workbench.theme`, set before the first paint). Added for a tool: `--panel` (windows a step lighter than the frame), `--ok`, `--hi-tint`, `--control` (input borders, 3:1 against the paper), `--wood`/`--wood-line`/`--wood-ink` (board in the drawings, per theme), a denser type scale (14 px UI, 13 px tables). `--muted` is a step darker than Locus's so 11 px text keeps 4.5:1 on `--tile`. Red keeps four meanings only (where you are, the selection, failures, loading): resize and drag feedback are grey. One all-caps level (the rail and side-panel section heads); input groups are in sentence case, sub-projects in wide Archivo. Every control shows a 2 px focus ring and answers a press (scale .97). Dockview's theme variables are mapped onto these tokens (`.wb-dock`). The drawings' own colours give way to the theme through classes (`mat-board`, `wall`, `sel`, …).

The layout ideas (rail, header, toolbar in a fixed order, window frame, status bar, Dev Panel) follow Schotter's app; nothing is copied from it (Schotter is employer work). The icons are drawn after Lucide (ISC).

## 4. API and the project interface

The back end only answers on 127.0.0.1:4200; the front end proxies `/api`.

| Method and path | Answer |
| --- | --- |
| `GET /api/health` | `{ok, service}` |
| `GET /api/projects` | `{projects: [{id, title, subtitle, status, parametric, models: [{file, bytes}], images: [{file, folder, bytes}]}]}` from the READMEs, `models/*.ifc` and `images/` + `drawings/` |
| `GET /api/projects/:id` | The project's `WORKBENCH` (title, summary, params). 422 for a model-only project |
| `POST /api/projects/:id/build` `{values}` | The build (below) plus `build` (cache key) and `modelUrl`. 422 with `{error}` when the Python refuses the input; 500 with the traceback's last lines when it fails |
| `GET /api/projects/:id/models/:file` | A project's own IFC |
| `GET /api/builds/:id/:build/:file` | The IFC of a build made from the app |
| `GET /api/blender/status` | `{reachable, port, server}`; a TCP connect, nothing sent |
| `GET /api/blender/info` | Blender and Bonsai versions and the file open in Bonsai (needs Blender) |
| `POST /api/blender/open` `{project, build?, file}` | Loads that model in Bonsai |
| `GET /api/blender/selection` | `{guids, file}`: what is selected in Bonsai |
| `POST /api/blender/select` `{guids}` | Selects those elements in Bonsai: `{selected, asked}` |
| `GET /api/cadcraft/status` | Is CADCraft's control port (7979) open |
| `GET /api/docs/:name` | `setup`, `decisions` or `workbench` as Markdown, read only |
| `GET /api/projects/:id/variants` | The project's variants: `[{id, name, notes, versions: [{v, at, message, values}]}]` |
| `POST /api/projects/:id/variants` `{name, notes?, message?, values}` | A new variant at v1; its id is made from the name (201) |
| `POST /api/projects/:id/variants/:vid/versions` `{message?, values}` | Appends the next version; 409 if nothing changed |
| `PATCH /api/projects/:id/variants/:vid` `{name?, notes?}` | Renames or annotates |
| `DELETE /api/projects/:id/variants/:vid` | Removes the file (git keeps what was committed) |
| `GET /api/projects/:id/files/:folder/:file` | A saved picture or drawing export (`folder` is `images` or `drawings`; PNG, JPEG, WebP, SVG, PDF) |

Ids, file names and build keys are checked against patterns; values against `{key: number | short string}` (zod). The cache keeps the last 40 builds per project.

**Build result** (from `workbench()` in `build.py`, plus the model check added by `lab.workbench`):

```
elements  [{guid, key, name, ifc_class, tag, material, product, part, shapes: [{min, size}]}]   mm, project coordinates
parts     [{id, title}]                 sub-projects, optional
tables    [{id, title, columns, rows: [{cells, ids, ok, link}], units?}]
checks    same shape as tables; ok per row
drawings  [{id, title, svg}]            shapes carry data-id = GlobalId
summary   [{label, value, ok?}]
notes     [str]                         assumptions to confirm
model     "kitchen-niche.ifc"          in the build folder
check     {schema, issues, triangulated, failed, ok, messages}   lab.ifc validate + triangulate
```

CLI behind it: `uv run python -m lab.workbench list | describe <project> | build <project> --values '<json>' --out <dir>`; exit 2 with `{"error"}` for refused input.

## 5. Status

Bonsai link verified live 2026-12-20 (Blender 5.2.3, Bonsai 0.9.1): Open in Bonsai about 1 s, the three shelves selected in Bonsai from the app and read back, Bonsai's front view shows the niche unmirrored. Sub-projects of 2026-12-19 verified the same way (kitchen niche with 67 elements, hiding the wall in 3D and drawings, Section B–B, the elevation PDF in a tile, the failing lid check shown red). Layout of 2026-12-19 verified the same way (side panels hidden and shown, full screen and back, picking in 3D scrolls only the element list, no console errors). Working (verified 2026-12-18 in Chrome, light and dark, with Playwright): project list; niche shelving builds, rebuilds on input changes (depth 300 makes the bracket check fail and the header turns red), all views linked both ways (table row → 3D, elevation and Properties; 3D pick → Properties and the marked check rows); Casa ATO (512 elements), FZK-Haus (82) and the sample apartment (83) open as models with properties from their property sets; `?select=` in the address; layout kept and reset; Dev Panel; production builds of both parts; no console errors.

Not built yet: see section 7.

## 6. Change log

| Date | Change |
| --- | --- |
| 2026-12-22 | Migration step 13: the back end's routes split by concern in `workbench-back/src/routes/` (projects, build with its cache in `buildCache.ts`, files, variants, integrations, docs; `common.ts` holds the id checks); the API is unchanged. Also from the review: a cache hit refreshes the build's time, so pruning can't delete a build a client is about to fetch (L23); the server answers only Host `localhost` or `127.0.0.1` on its port or the dev server's, which refuses DNS-rebinding pages (L22). **The 13-step migration is complete** |
| 2026-12-22 | Migration step 12: the toolbar has one group per thing it acts on: Design and "Workspace | Compare"; Views and Reset layout (hidden while comparing); a **Model** menu with Rebuild, Download the IFC and the Bonsai link (status line, Open in Bonsai, send and take the selection; a disabled item says why, instead of a tooltip); the selection and Inspect at the right end. Fit 3D left the toolbar (the 3D tile has Fit). One menu-button component (`ui/Menu.tsx`) serves Views and Model. The rail starts collapsed inside a project (52 px; opening it is remembered), so the workspace gets 52 % of the width at 1440 (38 % before). Blender is polled only while something shows its status (the Model menu, the open rail, a Tools page): none with the menu closed. The Inspect section is "Model tree" |
| 2026-12-22 | Migration step 11: **Compare is a mode**, not a tab. A "Views | Compare n" switch in the toolbar (parametric projects); Compare all and the Variants drawer switch to it. It takes the whole centre on the ground (the dock stays mounted underneath, so the tiles come back as they were) and Inspect steps aside. The 3D views fill 38 % of the height and line up over one table: the build's values as rows (marked where the built columns disagree, failed columns "–"), then the inputs that differ, then "Use these inputs", which loads that column and goes back to the views. Column names are one line with the full name as a tooltip. Compare all takes six choices at most; "30x10" formatting no longer touches words with an x. Layout storage v5 |
| 2026-12-22 | Migration step 10: the build's verdict is a **title block**, as on a drawing sheet: ruled cells, 18 px values, a failing cell tinted with a red top rule; the whole cell opens its help. The workspace lies on a darker **ground** (`--ground`) with a 6 px gap between the tile groups (dockview's theme `gap`), so the tiles read as sheets on a table; windows are a step lighter. Each fact once: the selection count stays in the toolbar only (gone from the status bar); the status bar says "model check IFC4: 0 issues, all 76 triangulated" instead of the tool's name. The help tooltip no longer reopens when focus returns to its value after the modal closes (it covered the tab bar) |
| 2026-12-22 | Migration step 9: one **Drawings** view and one **Sheets** view, each with a picker grouped by sub-project ("Shelves: cut list" shows as "Cut list" under Shelves), previous and next, and the sheet kept per project; saved exports and pictures are under "Saved exports" in Drawings (no tab of their own). The default layout is the stage (3D and Drawings side by side) with a strip below for Sheets and Checks; Compare opens only when asked. 17 tabs became 4, and the Views menu lists 5. Layout storage v4 |
| 2026-12-22 | Migration step 8: **Inspect** is a model tree over Properties. The tree goes sub-project (with its count and a switch to show or hide it in 3D and the drawings), IFC class, element; a sub-project or class name selects all of it; classes over 50 elements start closed; a selection made elsewhere opens the tree to it and scrolls the list. The Sub-projects section is gone (it is the tree's top level). Filter matching nothing says so; element names have their full text as a tooltip; selected rows are `aria-pressed` |
| 2026-12-22 | Migration step 7: the left column is **Design** only (parametric projects; a model project has no left panel). On top a compact bar says where the inputs came from (a variant version, the decided design or unsaved inputs) and what changed, with Save vN, Save as…, Reset and Undo (one place for all of them); the saved variants open as a drawer over the column (load, versions, tick up to six, Compare). Inputs fill the rest: 12 fields show on first load at 1440 × 900 (none before). The project lead and the old "N changed" bar left the Inputs. Sub-projects and Elements moved to the right column, now **Inspect** (Sub-projects, Elements, Properties); the toolbar's switches say Design and Inspect |
| 2026-12-22 | Migration step 6: a view registry. Each view module declares its kind, panel, icon and the views a project offers (`modules/**/view.ts`); `app/views.ts` lists them, and the workspace and the Views menu read only that list (the icon map in the toolbar and the list in the workspace are gone) |
| 2026-12-22 | Migration step 5: the front end in folders by module (`app/`, `core/`, `ui/`, `modules/<name>/`, see README "The front end as modules"); every component reads the slice hooks it needs and the `useStore()` facade is gone; prop-less regions and table rows are memoized, and Escape and the element count left `App`. Measured with the review's script: idle (Blender poll) 585 → 2 re-renders, a selection click 591 → 89, a keystroke through to a finished build 2,357 → 836 |
| 2026-12-22 | Migration step 4: the model state (`state/model.tsx`) loads the IFC, not the 3D view. The views show the shared `loaded` model and never dispose it; the model state frees a model once it is replaced. Elements and Properties now fill with the 3D tab closed (the review's confirmed bug: a model project with its 3D tab closed stayed on "Loading…"). The model file is kept with its project, so a switch never asks for the old project's file under the new one's name. `ElementInfo` moved to `types.ts` |
| 2026-12-22 | Migration steps 1 to 3 (review of 2026-12-21). **1**: the one store is split into providers in `workbench-front/src/state/`, one per concern, nested in dependency order: prefs, project (and the Blender poll), workspace, design (inputs, decided design, variants, undo), build, model (elements, selection, hover, visibility), compare. Each resets its own slice on a project switch; `storage.ts` is the one place that reads and writes localStorage. `useStore()` stays as a facade until step 5. **2**: the dock and the 3D view's ref are out of state: panels call `useWorkspace()` (`show`, `isOpen`, `reset`, `snapshot`/`restore`, `fit3d`) and `openCompare(items)`; only the Workspace component attaches dockview. The view types moved to `types.ts`. **3**: Compare builds through the build slice's `buildOnce()`, with the same error text as the main build (`buildMessage`). No change on screen |
| 2026-12-22 | Six problems from the 2026-12-21 review fixed before the migration ([reviews/2026-12-21](reviews/2026-12-21/README.md), P1 to P6). **P1**: a fixed side section (Variants, Sub-projects) is as tall as its content up to 40 % of the panel, then scrolls; the Compare button sticks to its foot. **P2**: the variants list names a file it can't read and lists the rest (`GET …/variants` now answers `{variants, invalid}`); a version date that can't be read is shown as written; dates from another year show the year. **P3**: loading a variant, a version, the decided design or a Compare column keeps the inputs before it, with Undo under the variant status (one undo in the store, shared with Reset's). **P4**: Compare marks a value when the built columns don't all agree (compared with the first column that built); a failed column shows "–" and the reason. **P5**: variant writes go through one queue on the back end, with unique temporary files, so concurrent saves and creates can't lose versions or ids. **P6**: the Blender poll changes the store only when the status changes. Also: Compare's count ignores ticks whose variant is gone; the range message says "at least" or "at most" when only one bound is set |
| 2026-12-20 | Variants and Compare (section 2c): named input sets saved as versioned JSON in `projects/<id>/variants/` (back end `variants.ts`, written atomically, ids checked), a Variants section in the left panel (load, save version, save as variant, version list, tick to compare), a Compare view with one 3D view per column on a shared camera, the summary values and the inputs that differ, and Compare all next to choice inputs. The camera fit moved to `viewer/fit.ts`, shared by the 3D view and Compare |
| 2026-12-20 | Rest of the UI review: **keyboard** — table rows (Tab, Enter or Space selects), drawings (arrow keys step through the elements, Enter selects, + − 0 zoom and fit; zoom buttons too), the 3D view (arrows pan, Shift orbits), the side-panel edge (arrows, Home, End, Enter), the Views menu (menu-button pattern: focus moves in, arrows, Escape returns), the theme radios (arrows), a skip link to the workspace; focus rings on every control (`all: unset` had removed them); the help window starts on its title and gives focus back on close; the tooltip has a real `aria-describedby` id and closes on Escape. **Status for screen readers**: build state, Bonsai messages, field errors and "changed" inputs are announced. **Look**: control borders and muted text to contrast, press feedback everywhere, red only for its four meanings, Fit as a word in the views and a crosshair in the toolbar (the four corners read as full screen), one all-caps level, hairline headers on key-value tables, the help window raised in dark with an entrance and a sticky title, labels in the storyboards clear of the drawing with leaders, Tools diagram relaid (labels off their lines, right-angle routes), larger hit areas. **Content**: "No rows" and "This build has no elements", plurals, "and N more" on big selections, prices and dates through `Intl`, a non-breaking space before mm, a two-line project summary with More…, Reset to decided values and Reset layout can be undone, Open in Bonsai asks before replacing a file Bonsai has open, the collapsed rail shows project initials, Cmd-click on a project opens a new tab |
| 2026-12-20 | Fixes after a UI review (break-ui, emil-design-eng, frontend-ui-engineering, web-design-guidelines; report-only, then these chosen): table names wrap instead of running into the next column; the loading line stops when a build is cancelled; inputs are tied to the project they were loaded for (a switch could save one project's inputs under another's name); Properties reads from the current model only (a closed model answers nothing; a rebuild reads again) and a failed load clears the old model; WebGL context released on unmount; Escape in a menu or the help window no longer clears the selection; a failed first build says so; hover lives in its own context (no app-wide re-render per hover); the dock is state, not a ref read during render. Narrow windows (< 1280 px): the rail collapses and Properties starts hidden, not saved, so the wide layout returns. Drawings with room context fit to the build and its labels (not the whole wall) and refit as the tile resizes until zoomed; text never under 11 px on screen; the sheet title is left out there (the tab names it) |
| 2026-12-20 | Help redone after review: concept storyboards (five frames, generic example, axonometric line work, one accent) instead of 3D views of the model; plain-language text with a Words glossary; header labels in plain words (Shelf front drop, Lid bend, person, Board sheets). Bonsai link in the toolbar (open the model, selection both ways) through the pinned MCP server; Tools pages for Blender and Bonsai and for CADCraft with live status, a connection diagram and the setup notes |
| 2026-12-19 | Help on the summary: tooltip with More…, modal with a 3D diagram of the mechanism and the explanation (what, how, why, this build's numbers) for Checks, Bracket droop, Lid under a person, Cost, Board. Content comes from `build.py` (`help`), diagrams from `viewer/diagrams.ts` (three.js with CSS2D labels) |
| 2026-12-19 | The 3D view showed the kitchen niche mirrored: the model itself was left-handed (fixed in `lab.furniture.ifc`, see lessons); the default and Front views now look from IFC −y (three's +z), the usual front. Project renamed `niche-shelving` → `kitchen-niche` (saved layouts and inputs of the old id are left behind). The corner option is a choice input; new tables "Corner: five options" and "Bench: frame" |
| 2026-12-19 | Sub-projects and images: the kitchen niche builds shelves, bench and corner, and the wall as context; the left panel lists the sub-projects (show, hide, select), inputs are headed by sub-project, the fit uses only what is shown, the default view looks from the left so the window wall stays behind; saved pictures and drawing exports open as tiles (`/files` route). Layout storage v3 |
| 2026-12-19 | Layout reworked after review: Inputs and Elements in a left side panel and Properties in a right one, outside the tiles, each hideable to a strip, resizable and with collapsible sections; only 3D, drawings and tables in the workspace, starting as two tiles; full-screen button per tile (and double-click on a tab); properties as key-value tables; input groups collapsible. Fixed: selecting an element scrolled the whole page up (the element list's `scrollIntoView`); the 3D fit cropped the model in narrow tiles and before the tile had its size. Layout storage v2 (old saved layouts are ignored) |
| 2026-12-18 | First version: back end, front end, `lab.workbench` (CLI, tables, orthographic SVG), the niche shelving's `build.py` refactored into a `Design` object with the workbench interface (shop files unchanged byte for byte, element GlobalIds unchanged) |

## 7. Open items

1. **Editing in the views** (agreed for later): move and stretch in 3D or in a drawing, written back as input values, with undo. Depends on the sample apartment's round-trip test.
2. **Rendering**: a nicer still of the 3D view (three.js path tracing, or Blender over MCP with the security rules in decision C).
3. **Drawings for architecture**: plans and sections cut from any IFC (IfcOpenShell's drawing tools or a section in three.js), not only the boxes a furniture build records.
4. **ids-review link**: ids-review's issues carry GlobalIds; `#/<project>?select=…` already selects them, but its models (Medical-Dental Clinic) live in that repo (`~/GitHub/ids-review/models/`). ids-review prefers a path option (an allow-listed outside folder the back end may serve) to a symlink into this repo, which could be committed by accident (2026-12-18). On its side: `record_issue` gets an `elements` field and the report links each issue to the viewer.
5. ~~**Save design variants**~~: done 2026-12-20 (section 2c). Later: a variant's notes field in the app, and comparing drawings and tables column by column, not only the 3D view and the summary.
6. **More parametric projects**: Casa ATO once its GlobalIds are stable. (The niche's base and lids: done 2026-12-19.)
7. **Web-only later?** Not needed to go online: the same Python can run in the back end's container (Coolify, the `coolify-app` pipeline). Running the Python in the browser (Pyodide with IfcOpenShell's WebAssembly build) is possible later if a no-server version is wanted; the front end would not change because it only sees the JSON.
8. Split the bundle (web-ifc on demand); test Safari and Firefox.
9. **Left from the UI review (2026-12-20)**, all minor: a summary with many items wraps the header to more rows (a "+3" overflow would keep its height; five items fit); tooltips wait 500 ms even when moving along a row of them; the element list is not virtualised (1,376 elements still select in about 100 ms); a narrow window wraps the toolbar onto two lines. All four are in the 2026-12-21 review (item 10).
10. **Modules and hierarchy (review of 2026-12-21)**: five full reports, the target structure (shell plus Project, Design, Build, Model and Link, Views, Inspect, Outcome, Compare, Help and Integrations, each owning one slice of state and one screen region, only the shell touching dockview), the six problems fixed first (P1 to P6) and a 13-step migration. Plan and status: [reviews/2026-12-21/README.md](reviews/2026-12-21/README.md). The step table there is the to-do list; this SPEC is updated with each step.

## 8. Lessons learned

1. `three`'s `Box3.setFromObject` reads world matrices: with `matrixAutoUpdate = false` meshes, call `updateMatrixWorld(true)` before fitting, or the camera frames the origin.
2. web-ifc returns y-up geometry: IFC +y (out of the wall, into the room) is three's −z. "Front" looks from −z.
3. Express's `sendFile` refuses paths through dot-folders (`.cache`) unless `dotfiles: "allow"`.
4. dockview's React bindings are a separate package (`dockview-react`); the `dockview` package is the core only. Keying the whole dock by project avoids disposed-API errors on a switch.
5. A build cache keyed on inputs alone serves stale drawings after a code change: the key includes the newest modification time of `build.py` and `src/lab/`.
6. A CSS class shared by two components (`.num` for the input box and numeric table cells) boxed every number in the tables; name component classes by component.
7. `scrollIntoView` scrolls every scrollable ancestor, `overflow: hidden` ones included, so the whole frame moved on selection. Scroll the list itself, and pin the frame with `position: fixed`.
8. Fitting a camera with the vertical field of view alone crops the model in a tall, narrow tile: use the narrower of the vertical and the horizontal angle, and refit on resize until the user takes the camera.
9. A model that looks mirrored is usually left-handed at the source, not a viewer bug: x right, y out of the wall towards you and z up is left-handed. Write right-handed IFC and compare a front view with the drawing.
10. A component that inherits a parent's descendant selector breaks in surprising ways: the summary's `.summary div` rule turned every div of the help modal (and the label layer of the 3D diagram) into a right-aligned column. Scope with `>` and render modals in a portal.
11. Deformations of a millimetre are invisible at true scale: draw them exaggerated, say by how much on screen, and let the reader change it.
12. An explainer must not repeat the workspace: a 3D view of the same model teaches nothing new. Explain the idea with the simplest example and keep the project's numbers to the side.
13. The Blender link reuses the lab's MCP client and its pinned server rather than speaking the add-on's socket protocol directly: one bridge, one set of security settings, and the app can't send arbitrary code.
14. Bonsai now installs as a Blender extension (`bl_ext.<repo>.bonsai`): `import bonsai` still works, but there is no `bonsai.__version__`; read the version with `addon_utils.module_bl_info`.
15. Drawings that include the room fit badly to the sheet: the wall up to the ceiling is most of the area. Fit to what is built, keep text at a readable screen size, and refit on resize until the user zooms.
16. A hover state in the one app-wide context re-renders every panel on each pointer move; keep fast-changing state in its own context and memoize the store's value.
17. `all: unset` on a button also removes the global focus ring, because it comes later at the same specificity; give each such control its own `:focus-visible` rule.
18. Focus can't move outside an open modal dialog, and React removes the dialog before an effect cleanup runs: close the dialog first, then focus the opener on the next frame.
19. A provider that resets its state on a project switch must not also reset a handle that a child attaches in the same commit: React runs the child's effects first, so the parent's reset wins and the handle stays empty (the dock came up as never ready). Let the child detach on unmount instead.
20. State that pairs two values set in different places (a project and its model file) must be kept as one value: for one render after a switch the new project meets the old file. When the 3D view loaded the model, its remount hid this; once a provider loaded it, the first render asked for the old file under the new project (a 404).
21. macOS file names ignore case: `Workspace.tsx` and `workspace.tsx` are one file there, so moving both into one folder overwrote the first (restored from git). Give files in one folder names that differ by more than case.
22. Splitting a context doesn't stop re-renders on its own: a parent that reads a slice re-renders every child without `memo`. Keep fast-changing reads in small leaf components (the Escape handler, a count) and memoize the regions.

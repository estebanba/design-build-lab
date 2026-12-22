# workbench as modules: map, screen, diagnosis, proposal

Report only, 2026-12-21. Nothing in the repo was changed. Read: `apps/workbench/SPEC.md`, `README.md`, all of `workbench-front/src` (store, api, App, components, panels, viewer), `workbench-back/src` (server, routes, variants, python, config, blender), `src/lab/workbench/` and the structure of `projects/kitchen-niche/build.py`. Screens measured with Playwright on the running app (kitchen-niche, fresh browser profile, so this is the default layout everyone gets first).

Screenshots and scripts: `<scratch>/audit2/modules/`

- `01-default.png`: default layout, 1440×900, light
- `02-compare.png`: Compare opened from Variants
- `03-selected.png`: a cut-list row selected
- `04-views-menu-inputs-scrolled.png`: Views menu open, Inputs section scrolled
- `shot.mjs`, `views.mjs`: the scripts (they also print the DOM inventory used below)

---

## 1. Module map as it is

### 1.1 The shape in one paragraph

There is one React context (`StoreProvider` in `store.tsx`, 395 lines, **45 members** in its interface) plus a second tiny context for hover. Every component calls `useStore()` and takes what it needs. The store holds unrelated concerns side by side: the project list and route, the theme, the side-panel visibility, the Blender poll, the inputs and the debounced build, the variants and their save calls, the compare items, the selection, hidden sub-projects, the loaded model's property reader, **and the dock API and a ref to the 3D view's `fit()`**. So the "modules" exist as files, but they don't have boundaries: each one can read and write anything, and several reach into the layout (`dock`) directly.

### 1.2 User-facing modules

| Module | Purpose | Files | State it owns (locally) | Reads from the store | Emits / calls |
| --- | --- | --- | --- | --- | --- |
| **Rail** (project picker + Tools nav + theme) | Choose a project or a Tools page; theme; version | `components/Rail.tsx` | collapsed (localStorage `workbench.rail`) | projects, projectsError, project, tool, blender, theme | `openProject(id)`, `openTool(id)`, `setTheme(t)` |
| **Header** (name + build summary) | Project title/subtitle; the build's 5 summary values with help; loading line | `components/Header.tsx`, `HelpTip.tsx` | – | project, result (summary, help), building | opens HelpModal through HelpTip |
| **Toolbar** | Left-panel switch; Views menu; Reset layout (+undo); Fit 3D; Rebuild / model select; IFC download; Bonsai group; selection chip; right-panel switch | `components/Toolbar.tsx`, `BonsaiGroup.tsx` | menu open, undoLayout | project, result, building, dock, viewRef, modelUrl, selection, modelFile, sides, blender | `rebuild()`, `dock.*` (showView, resetLayout, fromJSON), `viewRef.current.fit()`, `setModelFile`, `select([])`, `toggleSide`, `api.blender*` |
| **Left side panel** ("Inputs and elements") | Container with 4 collapsible sections | `App.tsx` (composition), `components/SidePanel.tsx` (`SidePanel`, `Section`) | width, section open/closed (`workbench.side.*`, `workbench.section.*`) | sides | `toggleSide` |
| ↳ **Sub-projects** | Show/hide each sub-project in 3D and drawings; name selects its elements | `panels/PartsPanel.tsx` | – | result.parts, elements, hiddenParts | `togglePart(id)`, `select(ids)` |
| ↳ **Variants** | Where the inputs came from; save version / save as variant; load a variant or version; tick up to 6 and Compare; delete | `panels/VariantsPanel.tsx` | picked, open lists, form, name, message, busy, error | project, description, values, variants, variantsError, current, complete, **dock** | `loadValues`, `saveVersion`, `saveVariant`, `removeVariant`, `setCompare(items)`, **`showView(dock, COMPARE_VIEW)`** |
| ↳ **Inputs** | The build.py params, by sub-project then group; reset to decided (+undo); per-input "decided: x"; **Compare all N** on choice inputs | `panels/InputsPanel.tsx` | closed groups (`workbench.inputs.closed.<p>`), moreText, undo | description, values, buildError, project, **dock** | `setValue`, `resetValues`, **`setCompare(...)` + `showView(dock, COMPARE_VIEW)`** |
| ↳ **Elements** | Every element by IFC class, filter; class heading selects the class; scrolls to a selection | `panels/ElementsPanel.tsx` | filter text | elements, selection, project, result, modelUrl | `select`, `setHover` |
| **Workspace** (dock) | Hosts views as dockview tiles; default layout; persisted layout | `components/Workspace.tsx`, `MaximizeAction.tsx` | dock api (local), laidOut | project, result, buildError | **`setDock(api)`** (publishes the dock into the store) |
| ↳ **3D viewer** | The IFC in three.js; pick, hover, fit/front/side/top; hidden parts | `panels/ViewerPanel.tsx`, `viewer/ifc.ts`, `viewer/fit.ts` | three scene, loaded model, camera moved/fitted | modelUrl, project, selection, hover, hiddenParts, partOf, **viewRef** | `select`, `setHover`, **`setModelElements`** (model-only projects), **`setModelInfo`** (publishes the property reader), **writes `viewRef.current`** |
| ↳ **Drawings** (one tab per SVG) | Build's SVGs; zoom/pan; pick/hover; keyboard stepping | `panels/DrawingPanel.tsx` | view box, moved, keyboard focus | result.drawings, selection, hover, hiddenParts, partOf | `select`, `setHover` |
| ↳ **Tables** (one tab per table) | Cut lists, shopping lists, positions, options… | `panels/TablePanel.tsx`, `TableView.tsx` | – | result.tables, selection | `select` |
| ↳ **Checks** | Check tables, model check, assumptions | `panels/ChecksPanel.tsx` | – | result.checks, result.check, result.notes | `select` (via TableView) |
| ↳ **Compare** | Columns: mini 3D (shared camera), summary, Use these inputs; Inputs that differ | `panels/ComparePanel.tsx` (+ `MiniViewer`, `CameraSync` inside) | built results per column, CameraSync | project, description, compare, complete, hiddenParts | **`api.build` directly** (its own build loop, bypassing the store's build), `setCompare`, `loadValues` |
| ↳ **Images** | Saved PNG/PDF exports | `panels/ImagePanel.tsx` | – | project | – |
| **Right side panel / Properties** | Key-value tables for the selection | `panels/PropertiesPanel.tsx` | info (from IFC) | selection, elements, modelInfo | `select` |
| **Status bar** | Build id + lab model check, or file + count; hovered element; selection count | `components/StatusBar.tsx` | – | project, result, buildError, building, elements, selection, modelFile, hover | – |
| **Help** | Tooltip + modal with storyboard per summary value | `HelpTip.tsx`, `HelpModal.tsx`, `Storyboard.tsx`, `viewer/concepts.ts`, `viewer/iso.ts` | tip/modal open | (entry passed as prop from Header) | – |
| **Tools page** | Blender/Bonsai and CADCraft: status, diagram, setup doc | `ToolPage.tsx`, `ConnectionDiagram.tsx` | doc, cad status | blender | `api.doc`, fetch `/api/cadcraft/status` (raw fetch, not via `api`) |
| **Bonsai link** | Open in Bonsai, selection both ways | `BonsaiGroup.tsx` (inside Toolbar) | busy, msg | project, result, modelFile, selection, blender | `api.blenderOpen/Select/Selection/Info`, `select` |
| **Dev panel** | Back-end call log | `DevPanel.tsx` | – | `calls` from api.ts | – |
| **App shell** | Frame; Escape clears selection; composes side panels | `App.tsx` | – | select, project, elements, sides, result, tool, variants | `select([])` |

### 1.3 Code-level modules

**Store slices (all in one `StoreProvider`)** — grouped by what they actually are:

| Slice (implicit) | Members | Notes |
| --- | --- | --- |
| Projects & route | projects, projectsError, project, openProject, tool, openTool; hash parse; `pendingSelect` (`?select=`) | Route is hand-rolled on `location.hash` |
| Preferences / chrome | theme, setTheme, sides, toggleSide (+ NARROW media) | UI layout state living next to domain state |
| Design | description, values, setValue, resetValues, complete, loadValues, valuesFor | `valuesFor` guards cross-project saves |
| Variants | variants, variantsError, current, saveVersion, saveVariant, removeVariant | Calls api; persists `current` per project |
| Build | result, building, buildError, rebuild (buildTick), debounced effect 300 ms with AbortController | The heart: values → api.build → result |
| Model (derived) | modelFile, setModelFile, modelUrl, elements, setModelElements, partOf, modelInfo, setModelInfo | Two sources glued with ternaries: parametric → `result`; model-only → elements pushed **up** by ViewerPanel |
| Linking | selection, select, hover (own context), setHover, hiddenParts, togglePart | The cross-view bus |
| Compare | compare, setCompare | Only the item list; building happens in ComparePanel |
| Integrations | blender (5 s poll) | Polled even when no one shows it |
| **Layout handles** | dock, setDock, viewRef | Imperative handles to UI, stored as app state |

**api.ts** — one flat object of 17 calls + the Dev Panel call log. Clean; the only shared boundary that is genuinely a module.

**viewer/** — `ifc.ts` (web-ifc loader → `LoadedModel {group, meshes, elements, info, edgeMat}`), `fit.ts` (camera fit, shared with Compare), `iso.ts` + `concepts.ts` (Help storyboards; not "viewer" at all, they're Help).

**Back end** (Express, 127.0.0.1:4200):
- `server.ts`: mounts `routes.ts` (as `api`) and `variants.ts`; error mapping (`LabError`).
- `routes.ts` (244 lines) mixes five concerns: projects list/describe, **build + disk cache** (key = project + code mtime + values; in-flight dedup; prune to 40), files (models, builds, images), Blender bridge routes, docs.
- `variants.ts`: CRUD for `projects/<id>/variants/*.json` (zod, atomic writes).
- `python.ts`: `runLab(args)` spawns `uv run python -m lab.workbench …`; `parseLab` maps exit 2 → 422, other → 500.
- `blender.ts`: TCP reachability + four fixed scripts via `lab.blender_mcp`.
- `config.ts`: paths, port, cache size.

**Python**:
- `src/lab/workbench/__main__.py`: CLI `list | describe | build`; reads READMEs; loads a project's `build.py` only if it defines `WORKBENCH`; adds the lab IFC check to the result.
- `src/lab/workbench/__init__.py`: `row()`, `table()` helpers; `drawing.py`: `ortho_svg`.
- `projects/kitchen-niche/build.py` (1,162 lines): `WORKBENCH` (title, summary, params with `part`/`group`) and `workbench(values, out_dir) -> dict` returning the **BuildResult**: elements, parts, tables, checks, drawings, summary (+help ids), help, notes, model; plus its shop-sheet path for the CLI.

The **BuildResult is the real contract of the whole app**. It already mixes three kinds of things: the *model* (elements, parts, model file), *views of the model* (drawings, tables) and *outcomes* (summary, checks, notes, help). The front end inherits that mix: tables and checks are separate tabs although checks are tables; summary sits in the header while its explanation (help) is a modal and its detail (checks) is a tab.

### 1.4 Interactions (edges)

Data flow, parametric project:

```
Rail --openProject(id)--> store.projectId --(effect)--> api.describe + api.variants
     --> description, values (defaults ⊕ localStorage), variants, current

Inputs --setValue--> store.values --(effect, 300 ms debounce, abort older)--> api.build(id, values)
     --> POST /api/projects/:id/build --> cache hit? result.json : runLab(build) --> python -m lab.workbench build
     --> project build.py workbench(values) + lab.ifc check --> BuildResult (+build key, modelUrl)
     --> store.result --> elements, partOf, modelUrl (derived)
          --> Header (summary), StatusBar (check), Workspace (which views exist; first layout waits for it)
          --> ViewerPanel (loads modelUrl via web-ifc) --setModelInfo(reader)--> store --> PropertiesPanel
          --> DrawingPanel, TablePanel, ChecksPanel, ElementsPanel, PartsPanel
```

Model-only project:

```
Rail --> project (no description) --> modelFile (localStorage or first) --> modelUrl
ViewerPanel loads it --setModelElements(els)--> store.elements --> ElementsPanel, StatusBar, Properties
```
Here a *view* is the producer of the domain data (elements). Close the 3D tab and the element list never fills.

Variants:

```
Variants --loadValues(v, from)--> store.values + current --> (build as above)
Variants --saveVersion/saveVariant/removeVariant--> api --> variants.ts --> projects/<id>/variants/*.json --> store.variants
Compare  --"Use these inputs"--> loadValues --> store.values
```

Compare:

```
Variants (tick + Compare)  --setCompare(items) + showView(dock, COMPARE_VIEW)--> ComparePanel
Inputs (Compare all N)     --setCompare(items) + showView(dock, COMPARE_VIEW)--> ComparePanel
ComparePanel --api.build per column (own loop)--> results --> MiniViewer ×N (CameraSync), summary table, inputs-that-differ
```

Linking (the selection bus):

```
Viewer / Drawing / Table row / Elements / Parts name / Properties list / From Bonsai --select(guids, additive)--> store.selection
  --> Viewer (paint), Drawing (classes), TableView (row marks), Elements (scroll), Properties (read IFC via modelInfo),
      Toolbar chip, StatusBar count, BonsaiGroup (To Bonsai)
Escape (App) --select([])
URL ?select= --pendingSelect--> applied once elements exist

Viewer / Drawing / Elements --setHover(guid)--> HoverCtx --> Viewer (tint), Drawing (tint), StatusBar (name)
Parts checkbox --togglePart--> hiddenParts --> Viewer (mesh.visible), Drawing (.part-hidden), Compare MiniViewers
```

Layout commands (the implicit coupling):

```
Toolbar --viewRef.current.fit()--> ViewerPanel (the ref is written by ViewerPanel on every render)
Toolbar --dock.showView / resetLayout / fromJSON--> dockview
Inputs, Variants --dock + showView(COMPARE_VIEW)--> dockview          (a form opening a window)
Workspace --setDock(api)--> store (so the above can reach it)
```

### 1.5 Where the coupling is implicit

1. **Everything through one context.** Any change to any of 45 members re-renders every consumer (hover was split out for exactly this reason, SPEC lesson 16). More important than speed: nothing says which module owns what. `setValue`, `select`, `togglePart` and `setDock` are equally available to every component.
2. **UI handles in app state.** `dock` and `viewRef` are layout objects published through the store. Inputs and Variants import `showView` from `components/Workspace.tsx` and `COMPARE_VIEW` from each other (`InputsPanel` imports `COMPARE_VIEW` from `VariantsPanel`). A form knows the docking library's API.
3. **Views produce domain data.** ViewerPanel pushes `elements` (model-only projects) and `modelInfo` (all projects) up into the store. Properties therefore depends on the 3D tab being mounted (`defaultRenderer="always"` hides this).
4. **Two build pipelines.** The store's debounced build and ComparePanel's own loop both call `api.build`; error handling, cancellation and caching semantics are written twice.
5. **The Workspace decides which views exist** (`viewsFor(project, result)` in Workspace.tsx), from the BuildResult. Toolbar imports it too. Adding a kind of view means editing Workspace, Toolbar (icons map) and the panel.
6. **"Decided design" logic in three files**: store (`resetValues`, `complete`), Variants (`defaults`, `dirty`, "Decided design" row with load), Inputs (reset with its own undo, per-field "decided: …"). The "dirty since variant" rule lives only in VariantsPanel.
7. **Sub-project is a cross-cutting concept with no home**: `result.parts` (PartsPanel), `description.parts` (Inputs headings), `element.part` (`partOf`), title prefixes in table and drawing names ("Shelves: cut list", "Bench: cutting plan"), `hiddenParts` in store.
8. **Persistence scattered**: 13 localStorage key families written from store, Rail, SidePanel/Section, InputsPanel, Workspace, theme bootstrap, each with its own try/catch or none (`SidePanel` and `Section` write without try/catch).
9. **App.tsx composes domain panels into the side panel** with conditions on `result.parts` and `variants.length`, so the layout file knows domain rules.

---

## 2. The screen as it is (1440×900, light, default)

See `01-default.png`. Measured regions:

| Region | x | width | Content |
| --- | --- | --- | --- |
| Rail | 0 | 232 | "workbench"; PARAMETRIC (Kitchen niche); MODELS (Casa ATO, FZK-Haus, Sample apartment); TOOLS (Blender and Bonsai, CADCraft); theme switch; version |
| Header | 232 | 1208 × 77 | Title + subtitle left; 5 summary values right (Checks, Shelf front drop, Lid bend person, Cost, Board sheets), each with "?" |
| Toolbar | 232 | 1208 × 40 | Inputs · Views ▾ · Reset layout · Fit 3D · Rebuild · IFC · ● Open in Bonsai · To Bonsai · From Bonsai · … · (n selected ×) · Properties |
| Left side panel | 232 | 320 × 756 | 4 sections: Sub-projects (115 px), Variants (330), Inputs (140), Elements (140) |
| Workspace | 552 | **548** | Tile 1: 3D (285 px wide). Tile 2: 16 tabs (Elevation visible, Section A–A, "▾ 15" overflow) (263 px wide) |
| Right side panel | 1100 | 340 | Properties: one sentence "Select an element…" |
| Status bar | 232 | 1208 × 26 | build id, IFC4 check; hover; selection count |

**Counts**

- Top-level regions: **7** (rail, header, toolbar, left panel, workspace, right panel, status bar), plus **2** dock tiles = 9 framed areas before anything is opened.
- Left panel: **4** peer sections; inside Inputs **2** sub-project headings, **7** collapsible groups, **24** fields; inside Variants **2** pseudo-rows + **5** variants each with an expandable version list + 2 forms on demand.
- Workspace: **17** views (1 + 16 tabs) of **6** kinds: 1 3D, 5 drawings, 8 tables, Checks, Compare, 1 PDF image. The Views menu lists all 17 flat, and all are ticked (all open), so it neither navigates nor organizes (`04-views-menu-inputs-scrolled.png`).
- Toolbar: **10** controls in **5** groups, mixing layout (panel switches, Views, Reset layout), view command (Fit 3D), build (Rebuild), export (IFC), integration (Bonsai ×3) and selection.
- Header summary: **5** values.
- Independent collapse/hide states: rail, left panel, right panel, 4 sections, 7 input groups, 5 version lists, per-tile maximize, Section heads persisted: **> 20 toggles**, 13 localStorage key families.
- **156** enabled buttons on the default screen.
- **Nesting depth**: left column is SidePanel → Section → sub-project heading → group fieldset → field = **5 levels** in 320 px, with two different collapse affordances (section caret, group caret) that look alike. Workspace: Workspace → tile → tab → view → view's own floating toolbar (Fit/Front/Side/Top or −/+/Fit) = 4 levels.

**Space**: chrome columns (rail 232 + left 320 + right 340) take **892 of 1440 px (62 %)**. The model, the thing the tool exists to show, gets 285 × 700 px. The right column (340 px) shows one sentence until something is selected. The cut list in the second tile is 263 px wide and opens horizontally scrolled mid-row (`03-selected.png`).

**The primary control is hidden**: the left column's sections share 724 px; the Inputs section body gets **109 px visible of 1432 px of content (7.6 %)**, and those 109 px are the summary paragraph and the reset bar: **not a single input is visible on first load** (`01-default.png`). Variants, a secondary activity, gets 330 px. The left column has three nested scroll areas.

**Same concept in two (or more) places**

| Concept | Where it appears |
| --- | --- |
| Selection count | Toolbar chip, status bar right, Properties heading ("3 selected") |
| Fit the 3D view | Toolbar "Fit 3D" and the 3D tile's own "Fit" |
| Build in progress | Header red line, status bar "Building…", workspace watermark, viewer note, Checks/Table "Building…" |
| Build error | Status bar (red), banner at top of Inputs, workspace watermark ("the reason is at the top of Inputs") |
| Checks | Header "Checks all pass" (help modal), Checks tab, status bar model check, Checks tab's "Model" section (same model check again) |
| Summary values | Header; each Compare column |
| Decided design | Variants "Decided design" row + "load"; Inputs "Reset to decided values"; per-field "decided: x"; Compare column "Decided design" |
| Sub-projects | Sub-projects section (show/hide/select); Inputs headings; table and drawing tab names as prefixes; not in the Elements list (which is by IFC class) |
| Corner options | 5 saved variants "Corner 1…5"; table tab "Corner: five options"; "Compare all 5" next to the corner input |
| Entering Compare | Variants "Compare N"; Inputs "Compare all N"; Views menu "Compare"; the Compare tab already open by default (empty) |
| Element browsing | Elements section (by class), Sub-projects names (select by part), Properties multi-select list |
| Elevation | "Elevation" SVG tab and "niche shelving elevation · PDF" tab |
| Bonsai | 3 buttons + dot in the project toolbar; "Blender and Bonsai" in the rail as a page |

**No clear owner**

- *Sub-projects*: are they a design structure (inputs are grouped by them), a visibility filter (checkboxes), a selection set (names), or a tree level (counts)? They're placed at the top of the *design* column, above Variants, as if they were a design input.
- *Checks/Outcome*: header owns the headline, a tab owns the detail, Help owns the explanation, status bar owns the model check.
- *Compare*: a tab peer of "Bench: frame", but behaves like a mode (it builds its own models, has its own camera and its own way back into the inputs).
- *Images*: exports of drawings already shown live, placed as tabs among live views.
- *Tools*: integration pages placed as rail items beside projects, and the same integration as project toolbar buttons.

---

## 3. Diagnosis: why it reads as "a patch of tiles without hierarchy"

1. **Every container is the same kind of thing.** Rail, side panels, sections, tiles and tabs all render as bordered boxes with a small caps or 14 px title and a close/collapse control. There's no visual difference between "this is the main thing" (the model), "this is how you change it" (inputs), "this is what came out" (checks, cost, cut list) and "this is how you look at one part" (properties). Equal weight everywhere = no hierarchy.

2. **Peers that aren't peers in the left column.** Sub-projects (a visibility filter), Variants (saved states of the design), Inputs (the design itself) and Elements (a model browser) are stacked as four equal sections sharing one 724 px column. Two of them belong to *design*, two to *inspecting the model*. The ordering puts the most-used one (Inputs) third and gives it 7.6 % of its content.

3. **Views of different kinds all as equal dock tabs.** 17 tabs in one strip: a 3D model, five drawings, eight tables, a report (Checks), a mode (Compare) and a file (PDF). Tables of two sub-projects interleave (Shelves: cut list, …, Corner: five options, Bench: cut list…). Dockview gives freedom of arrangement, but with no grouping the arrangement *is* the organization, and the default puts 16 different things behind one tab strip that's 263 px wide and shows two titles.

4. **Outputs have no place.** The build's outcomes — does it pass, what does it cost, how many sheets, what to buy, what to cut — are split between the header (headline numbers), a Checks tab, eight table tabs and the status bar. There is no "results" area, so the answer to "is this design good and what does it take to build" is assembled by the reader from four regions.

5. **The toolbar is a list of everything.** Panel switches, layout, camera, build, export, an external app and the selection all sit in one row with equal weight. It's not scoped to anything: "Fit 3D" acts on one tile, "Rebuild" on the design, "Open in Bonsai" on the integration.

6. **Modes are dressed as tiles.** Compare is a different activity (judge options side by side, then choose one); here it's a tab next to "Bench: frame", is opened by default while empty, and is entered from three places.

7. **Chrome outweighs content.** 62 % of the width is rail and side panels; the model gets 285 px. Properties reserves 340 px for one sentence. When the screen's centre is small and the edges are full, the eye has no anchor.

8. **Duplicated status breaks the sense of owner.** When the selection count, build state, checks and "decided design" each appear in three or four places, none of them reads as *the* place. Hierarchy comes from each fact living once, in the region that owns it.

9. **Code mirrors the screen.** One store with 45 members; components importing the dock; App.tsx deciding which domain sections exist. With no module boundaries in code, there was never a forcing function for module boundaries on screen: each new feature (Variants, Compare, Sub-projects, Bonsai) was added as another section, another tab or another toolbar group.

---

## 4. Proposed modular structure

### 4.1 Principle

Six domain modules plus a thin shell. Each module owns one slice of state and one region of the screen, exposes a small hook as its interface, and talks to others only through those hooks (never through the dock or another module's components). The BuildResult remains the contract with Python; the front end splits it into *model*, *views* and *outcome* in one selector, not by changing Python.

```
               ┌─────────── Shell (route, theme, layout, workspace commands) ──────────┐
               │                                                                        │
  Project ──► Design ──values──► Build ──result──► Model ──elements/url──► Views (3D, Drawings, Sheets)
  (picker)    (inputs,           (debounce,        (elements, partOf,         ▲   │
              variants,           cache, errors)    modelInfo; from build     │   │ select/hover
              decided)                   │          or from file)             │   ▼
                 ▲                       │                                  Link (selection, hover, visibility)
                 │                       ▼                                    ▲   │
                 │                    Outcome (summary, checks, cost,          │   ▼
                 │                     cut/shop lists, notes) ──► Help       Inspect (model tree, properties)
                 │
              Compare (items → builds via Build.buildOnce → columns; "use" → Design.load)

  Integrations (Bonsai, Tools pages, Dev panel): read Model + Link, never write Design.
```

### 4.2 The modules, their state and interfaces

**0. Shell** (`src/app/`)
- Owns: route (`#/project`, `#/tools/x`, `?select=`), theme, side visibility/widths, and the **workspace command interface**.
- Interface: `useShell(): { route, openProject, openTool, theme, setTheme }` and `useWorkspace(): { show(viewId), reset(), mode, setMode('design'|'compare') }`. Views register themselves (see 4.4); nobody else touches dockview.
- Talks to: nobody's internals. Hosts regions.

**1. Project** (`modules/project/`)
- Owns: projects list, current project, model file choice for model-only projects.
- Interface: `useProject(): { projects, project, error, modelFile, setModelFile }`.
- UI: Rail (projects only).

**2. Design** (`modules/design/`) = Inputs + Variants + "decided"
- Owns: description, values, valuesFor, current variant/version, variants list, closed groups.
- Interface: `useDesign(): { description, values, setValue, reset, undoReset, load(values, from), isChanged(key), changedCount, source: {variant, v, dirty}, variants, saveVersion, saveVariant, removeVariant }`. "Dirty since variant" and "decided" logic live here once.
- UI: left column, Design only. A one-line **variant bar** at the top ("Corner 2 · v3 · changed  [Save] [Variants ▾]"), the Inputs filling the rest of the height. The variant list with versions and ticks opens as a popover/drawer from "Variants ▾", where "Compare ticked" sits.
- Emits: values (consumed by Build), `compare.open(items)` (via Compare's hook, not the dock).

**3. Build** (`modules/build/`)
- Owns: result, building, error, build key; the debounce/abort loop. Also `buildOnce(values, signal)` used by Compare so there's one pipeline (same error mapping, same cancellation).
- Interface: `useBuild(): { result, building, error, rebuild }`, `buildOnce()`.
- UI: none of its own except the loading line in the shell and the error, shown **once** (top of the Design column, or a single banner over the stage).

**4. Model + Link** (`modules/model/`)
- Model owns: elements, partOf, modelUrl, `modelInfo` reader. Source is `build` (parametric) or `file` (model-only). Loading the IFC for model-only projects belongs here (a loader hook that the viewer *uses*), not in the viewer pushing elements up. Properties then works even if the 3D tab is closed.
- Link owns: selection, select, hover (own context, as now), hiddenParts, togglePart, `?select=` pending.
- Interface: `useModel()`, `useSelection()`, `useHover()`, `useVisibility()`.
- This is the bus every view subscribes to. It's the most valuable split: it's what makes 3D, drawings and tables feel like one linked thing.

**5. Views** (`modules/views/{viewer3d,drawings,sheets,images}/`)
- Each is a pure consumer of Model + Link + (for drawings/sheets) Build.result, and emits only `select`/`setHover`.
- 3D exposes its camera commands via the view registry (`commands: { fit }`), not a ref in global state; the toolbar's Fit goes away (the tile has one).
- **Drawings** becomes **one view with a sheet picker** (Elevation, Section A–A, Section B–B, cutting plans), grouped by sub-project. **Sheets** becomes **one view with a picker** for tables, grouped by sub-project (Shelves: cut list, shopping list, positions; Bench: cut list, frame, shopping list, carcasses; Corner: five options). Users can still pop a sheet out into its own tile (dockview supports this), but the default is one tab per *kind*.
- Images: listed inside Drawings' picker under "Saved exports", not as first-level tabs.

**6. Inspect** (`modules/inspect/`) = model tree + properties + sub-project visibility
- Owns: filter text, tree expansion.
- UI: right column, two stacked parts: **Model tree** (sub-project → IFC class → element, with the eye/visibility checkbox on sub-project rows and counts) and **Properties** below it (or replacing the bottom half only when there is a selection). This absorbs Sub-projects and Elements from the left column. Sub-projects become what they are: the top level of the model's tree.
- Interface: reads Model + Link; writes `select`, `setHover`, `togglePart`.

**7. Outcome** (`modules/outcome/`) = summary + checks + cost + model check + assumptions
- Owns: nothing persistent; a selector over `result` (`summary`, `checks`, `check`, `notes`, `help`) and which cost/cut tables count as outcome.
- UI: the header's summary strip stays as the **headline**, but a click on a value opens the **Outcome view** scrolled to that item (checks table, cost breakdown, board sheets), with "?" opening Help. The model check moves here from the status bar (status bar keeps one dot). Checks stops being a separate concept from the headline.
- Talks to: Help (passes a help id), Link (check rows select elements).

**8. Compare** (`modules/compare/`)
- Owns: items, per-column results, CameraSync.
- Interface: `useCompare(): { items, open(items), remove(key), clear() }`. `open` sets items **and** asks the shell to switch mode; Inputs and Variants never touch the dock.
- UI: a **mode** of the centre stage (segmented "Design | Compare (n)" in the toolbar or header), not a tab. It replaces the stage; the Design column stays so you can still change inputs; "Use these inputs" calls `design.load()` and returns to Design mode.

**9. Help** (`modules/help/`): HelpTip, HelpModal, Storyboard, `concepts.ts`, `iso.ts` (move out of `viewer/`). Interface: `<HelpTip id>` reading `result.help`. Already well bounded.

**10. Integrations** (`modules/integrations/{bonsai,tools,dev}/`): Bonsai link reads Model + Link, writes only `select`. The Blender poll moves here and runs only while something shows it (the bonsai menu or the Tools page). UI: one **"Bonsai ●"** menu button in the toolbar (Open, To, From inside), and Tools moved to the rail's foot as a small "Tools" group or a gear entry, so the rail is about projects.

### 4.3 Matching screen hierarchy

```
┌ Rail (projects; collapsible; Tools + theme at the foot) ┐
│ ┌ Header: Project title · [Design | Compare n] · Outcome strip (5 values, click → Outcome) ┐
│ ├ Toolbar (scoped, short): Rebuild · IFC ↓ · Bonsai ● ▾ · Layout ▾                 n sel × ┤
│ ├──────────── Design ────────┬──────────── Stage ──────────────────┬──── Inspect ─────────┤
│ │ Variant bar (1 line)       │  PRIMARY                            │ Model tree           │
│ │ ─────────────────────────  │  3D  |  Drawings ▾ (sheet picker)   │  ▸ Shelves 39  👁    │
│ │ Inputs (full height)       │                                     │  ▸ Bench …   31  👁  │
│ │   Shelves                  │                                     │  ▸ Wall      6   👁  │
│ │     Niche ▸ Shelves ▸ …    │                                     │ ──────────────────── │
│ │   Bench and corner         │─────────────────────────────────────│ Properties           │
│ │     Corner ▸ Bench ▸ …     │  SECONDARY (bottom, resizable)      │ (only with selection │
│ │                            │  Sheets ▾ · Outcome                 │  grows; else a hint) │
│ └────────────────────────────┴─────────────────────────────────────┴──────────────────────┘
│ Status: build id · ● model check · hovered element                                       │
```

- **Primary (always visible, largest)**: the Stage — 3D and Drawings side by side (2 tiles). This is the centre of gravity; it should get ≥ 55 % of the width at 1440.
- **Secondary (always visible, compact)**: Design column (left) with Inputs at full height; the Outcome headline in the header.
- **Tertiary (on demand)**: Sheets + Outcome detail in a bottom dock group (collapsed to its tab bar by default, or one of the two stage tiles in a short window); Inspect column (collapsed to a strip until something is selected or the tree is opened, or narrow at 260 px); Variants list (popover); Compare (mode); Help (modal); Bonsai (menu); Tools (page).
- Each fact lives once: selection count only in the toolbar chip; build state only in the loading line + one error banner; model check only in the status bar dot and the Outcome view; Fit only on the 3D tile.
- Visual levels (to give the eye a hierarchy, not just regions): stage tiles on `--panel` with no heavy titles; side columns on `--bg` with one title style; only the Design column uses group headings (sub-project in wide Archivo, group sentence-case), and only one collapse affordance per level.

Rough widths at 1440: rail collapsed 52 (or 232 if open) · Design 300 · Stage ~800 · Inspect 260 (or 30 px strip). With the rail open the stage is still ~620, more than double today's 3D tile.

### 4.4 Code restructuring

```
src/
  app/            App.tsx (regions only), Shell.tsx, routes.ts, theme.ts, Workspace.tsx (dockview host), viewRegistry.ts
  core/           api.ts, types.ts, storage.ts (one read/write with try/catch, key helpers), useMedia.ts
  modules/
    project/      ProjectProvider.tsx, Rail.tsx
    design/       DesignProvider.tsx, InputsPanel.tsx, NumberField.tsx, VariantBar.tsx, VariantsPopover.tsx
    build/        BuildProvider.tsx, buildOnce.ts
    model/        ModelProvider.tsx, LinkProvider.tsx (selection, hover, visibility), loadModel.ts
    views/
      viewer3d/   ViewerPanel.tsx, ifc.ts, fit.ts
      drawings/   DrawingsView.tsx (picker), DrawingCanvas.tsx (today's DrawingPanel)
      sheets/     SheetsView.tsx (picker), TableView.tsx
      images/     ImagePanel.tsx
    inspect/      InspectPanel.tsx, ModelTree.tsx, PropertiesPanel.tsx
    outcome/      SummaryStrip.tsx, OutcomeView.tsx (checks, cost, model check, assumptions), selectors.ts
    compare/      CompareProvider.tsx, CompareView.tsx, MiniViewer.tsx, CameraSync.ts
    help/         HelpTip.tsx, HelpModal.tsx, Storyboard.tsx, concepts.ts, iso.ts
    integrations/ bonsai/BonsaiMenu.tsx, tools/ToolPage.tsx, tools/ConnectionDiagram.tsx, dev/DevPanel.tsx
  ui/             SidePanel.tsx, Section.tsx, icons.tsx, MaximizeAction.tsx
```

- **View registry** (`app/viewRegistry.ts`): each view module exports `{ id, title, icon, group: 'stage'|'sheets'|'outcome', component, available(project, result) }`. Workspace and the Layout menu read the registry; adding a view touches only its module.
- **Providers nest in dependency order**: `Shell > Project > Design > Build > Model > Link > Compare`. Each is ~50 to 120 lines. A module's hook is its contract; module folders import each other only through `index.ts` exports (hooks and the top component).
- **Rule**: no module imports dockview or another module's components; cross-module actions are hook calls (`compare.open`, `design.load`, `workspace.show('outcome', {focus: 'cost'})`).
- **Back end**: split `routes.ts` into `routes/projects.ts`, `routes/build.ts` (with the cache in `buildCache.ts`), `routes/files.ts`, `routes/blender.ts`, `routes/docs.ts`; `variants.ts` stays. Small and mechanical.
- **Python**: no change needed now. Optionally later, `workbench()` could return `{model, views, outcome}` groups, but a front-end selector achieves the same without touching build.py.

### 4.5 What NOT to do (proportionate to a one-person local tool)

- Don't adopt Redux, MobX or an event-bus library. Split contexts are enough. (Zustand with selectors is acceptable if re-renders become a problem, but pick one, not both, and not now.)
- Don't build a plugin system, micro-frontends, lazy module loading or a dependency-injection layer. A registry array and a folder convention are the whole "architecture".
- Don't add a router library; the hash route is fine and already handles `?select=`.
- Don't remove dockview. Keep it for the stage and the bottom group; just stop putting everything into it and stop letting forms reach it.
- Don't rewrite the views. ViewerPanel, DrawingPanel, TableView, ComparePanel's internals are sound; they move folders and lose store access they don't need.
- Don't generalise Model sources beyond the two that exist (build, file). No "data source" abstraction.
- Don't change the BuildResult or the Python CLI as part of this; that's a separate decision.
- Don't make every module dockable/floatable "for flexibility". Fixed regions with one dock area is what creates hierarchy.
- Don't introduce a design-system component library; the tokens and few primitives already in `styles.css` are enough.

---

## 5. Migration steps (each shippable on its own)

Each step leaves the app working and the SPEC updatable in the same commit.

1. **Storage helper + store split behind a facade (no UI change).** Add `core/storage.ts`. Split `StoreProvider` into Project, Design (values + variants), Build, Model, Link (selection/hover/visibility), Compare, Prefs providers; keep `useStore()` as a facade that spreads all of them so no component changes yet. Verify with the existing Playwright scripts.
2. **Remove UI handles from state.** Replace `dock`/`setDock`/`viewRef` with `useWorkspace()` (`show`, `reset`, `fit3d` via a registered command) and `useCompare().open(items)` (sets items, shows Compare). InputsPanel and VariantsPanel stop importing `Workspace.tsx` and each other.
3. **One build pipeline.** Extract `buildOnce()` from the store loop; ComparePanel uses it. Same error text and cancellation everywhere.
4. **Model owns model loading.** Move the model-only IFC load and `modelInfo` into ModelProvider (`loadModel.ts`); ViewerPanel only renders a `LoadedModel` it's given. Properties and Elements now work with the 3D tab closed.
5. **Move files into `src/modules/*`** (pure move + import paths); migrate each component from `useStore()` to its module hooks; delete the facade when no one uses it.
6. **View registry.** `viewsFor` and the Toolbar icon map are replaced by registrations in each view module.
7. **Left column = Design.** Variant bar (one line) + Variants popover; Inputs take the full height. Sub-projects and Elements leave the left column.
8. **Right column = Inspect.** Model tree (sub-project → class → element, with visibility toggles and counts) above Properties; collapsed to a strip by default at < 1600 px or when nothing is selected (decide which and record it).
9. **Consolidate views.** One Drawings view with a sheet picker (images under "Saved exports"), one Sheets view with a picker grouped by sub-project. New default layout: stage = 3D | Drawings; bottom group = Sheets, Outcome (collapsed). Bump `LAYOUT_VERSION`.
10. **Outcome.** Checks becomes the Outcome view (checks, cost lines, board sheets, model check, assumptions); the header strip's values open it at the right place; "?" opens Help. Remove the model check text from the status bar (keep the dot) and the duplicate selection count/build state.
11. **Compare as a mode.** Header/toolbar segmented control "Design | Compare (n)"; Compare no longer a tab or opened by default; "Use these inputs" loads and returns to Design.
12. **Toolbar and rail tidy.** Toolbar: Rebuild, IFC, Bonsai ● ▾ (menu with the three actions), Layout ▾ (Reset), selection chip. Rail: projects only; Tools and theme at the foot. Blender poll only while the Bonsai menu or Tools page is visible.
13. **Back-end route split** (`routes/*.ts`, `buildCache.ts`), no API change.

Steps 1 to 6 are code-only and invisible to the user (they make 7 to 12 cheap). Steps 7 to 12 are the visible hierarchy; 7 and 9 alone fix most of the "patch of tiles" impression (Inputs visible, stage wide, 17 tabs → 4).

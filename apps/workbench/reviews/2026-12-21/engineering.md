# workbench front end: engineering review against `frontend-ui-engineering`

Date: 2026-12-21. Report only: no file in any repo was changed (`git status` clean before and after; the production build was written to the scratchpad, not to `dist/`).

Scope: `apps/workbench/workbench-front/src` (React 19, TS, Vite 8, dockview-react 8, three 0.187, web-ifc 0.0.81) and `apps/workbench/workbench-back/src/variants.ts` (plus the routes, server and Python runner it depends on). Read in full: SPEC.md, every `.ts/.tsx` under `src/` except the storyboard content in `viewer/concepts.ts` (read the structure and exports), `styles.css` (scanned), the skill `SKILL.md` and `references/shared/accessibility-checklist.md` (its only reference file).

Evidence used besides reading the code:
- `npx tsc --noEmit -p .` and `npm run build` (output redirected to the scratchpad).
- Playwright against the running app on http://localhost:5430 (scripts in `scratchpad/audit2/eng/`: `audit.mjs`, `renders.mjs`, `close3d.mjs`; raw output `audit-out.json`; screenshots `vp-320/768/1024/1440.png`). These measured the tab order and focus rings, the dialog, the Views menu, Compare's WebGL contexts, the layout at 320, 768, 1024 and 1440 px, console errors, and how many React components re-render on each action (a React DevTools hook that counts the function components that actually ran in each commit).
- No save, delete or other write to the variants API was made, because that would have written files into `projects/`. The back-end race findings come from reading the code.

Severity: **High** means it breaks a feature or blocks the app from growing. **Medium** means a real defect or a skill violation that users or the next feature will hit. **Low** means a small defect or a quality issue. **Info** means worth knowing, with no action needed now.

---

## Part 1. Architecture and modularity (the user's concern)

> "UI is a patch of tiles without any hierarchy and modularity. I would like to understand this app as modules that interact with each other."

The concern is accurate, and it has a cause in the code as well as in the layout. The app does have modules in its head: projects, design inputs, build, model, selection, variants, workspace, help, Bonsai. In the code they all share one context, one folder split (`components/` and `panels/`) that cuts across them, and two global imperative handles (`dock`, `viewRef`) that let any component drive any other. The UI shows the same flatness: every concern is a tile, a side-panel section or a toolbar button at the same visual level.

### 1.1 What is there now

**One store, nine concerns, 45 members** (`store.tsx:12-70`, value at `store.tsx:378-389`):

| Concern | Members | Who uses it |
| --- | --- | --- |
| Routing and projects | `projects, projectsError, project, openProject, tool, openTool` (+ hash parsing `118-124`, `201-210`, `230`) | Rail, App, every panel (`project`) |
| Design inputs | `description, values, setValue, resetValues, complete, loadValues` | InputsPanel, VariantsPanel, ComparePanel |
| Build | `result, building, buildError, rebuild` (effect `253-277`) | Header, Toolbar, StatusBar, Workspace, every tile |
| Model source | `modelFile, setModelFile, modelUrl, elements, setModelElements, modelInfo, setModelInfo, partOf` | ViewerPanel (**writes** elements and modelInfo), Elements, Properties, Parts |
| Selection and hover | `selection, select, setHover` (+ `HoverCtx`) | nearly everything |
| Visibility | `hiddenParts, togglePart` | Parts, Viewer, Drawing, Compare |
| Workspace and UI | `dock, setDock, viewRef, sides, toggleSide, theme, setTheme` | Toolbar, Variants, Inputs, Workspace, Rail, App |
| Integrations | `blender` (polled `133-142`) | Rail, Bonsai group, ToolPage |
| Variants and compare | `variants, variantsError, current, saveVersion, saveVariant, removeVariant, compare, setCompare` | VariantsPanel, InputsPanel, ComparePanel |

**Cross-module reach** (a module drives another module's internals instead of asking it):
- `dock: DockviewApi` lives in the global store (`store.tsx:38-39, 186`). `VariantsPanel.tsx:45` and `InputsPanel.tsx:137` call `showView(dock, COMPARE_VIEW)`. `Toolbar.tsx:96,105,109` call `showView`, `dock.fromJSON` and `resetLayout`. A side-panel form therefore knows about dockview, panel ids and the layout functions.
- `viewRef` (`store.tsx:40, 188`) is a mutable ref to the 3D view's `fit()`. ViewerPanel writes it on every render (`ViewerPanel.tsx:144-149`) and Toolbar calls it (`Toolbar.tsx:115`). This is a hidden channel: with two 3D views, the last one to render wins.
- `InputsPanel.tsx:6-7` imports `showView` from `components/Workspace` and `COMPARE_VIEW` from `panels/VariantsPanel`, so one panel imports a constant from a sibling panel.
- `viewer/ifc.ts:5` (a three.js and web-ifc loader that should know nothing about React) imports `ElementInfo` from `store.tsx`.
- **A view is the data source.** ViewerPanel pushes `setModelElements` and `setModelInfo` into the store (`ViewerPanel.tsx:232-233`). For a model-only project, the Elements list and the IFC part of Properties exist only while a 3D tile is mounted. **Measured** on FZK-Haus: close the 3D tab, and Properties drops to the "Element" group with no IFC property sets. Reload, and the Elements panel says "Loading the elements…" for good, because the saved layout has no 3D tile. That is a **High** bug that comes straight from the module boundary being in the wrong place (see 2.1).
- **The view registry is in four places.** Adding a view kind means editing the `components` map (`Workspace.tsx:13-20`), the `ViewKind` union (`Workspace.tsx:23`), `viewsFor` (`Workspace.tsx:33-51`), and the `ICON` map in `Toolbar.tsx:10`, plus `COMPARE_VIEW` (`VariantsPanel.tsx:12`), which duplicates the Compare entry of `viewsFor`.
- **Duplicated subsystems.** The three.js scene setup (renderer, lights, camera, OrbitControls, rAF render, ResizeObserver, disposal) is written twice, in `ViewerPanel.tsx:37-133` and `ComparePanel.tsx:79-133`. `cssVar` and `dark()` are copied (`ViewerPanel.tsx:9,159`, `ComparePanel.tsx:11-14`). Values equality is in two places (`VariantsPanel.tsx:10`, `ComparePanel.tsx:190` and back-end `variants.ts:102`). Number formatting is written four times with four precisions (`InputsPanel.tsx:9` 3 dp, `ComparePanel.tsx:180` 2 dp, `TableView.tsx:4` 2 dp, `PropertiesPanel.tsx:4` 1 dp). localStorage is wrapped safely in `store.tsx:100-114`, but the wrapper is bypassed in seven places (see L5).

**The folders do not match the modules:**
- `panels/` mixes dock tiles (Viewer, Drawing, Table, Checks, Image, Compare), side-panel content (Inputs, Elements, Properties, Parts, Variants) and a shared presentational component (TableView).
- `components/` mixes the app shell (Rail, Header, Toolbar, Workspace, SidePanel, StatusBar), feature widgets (BonsaiGroup, HelpTip, HelpModal, Storyboard, ToolPage, ConnectionDiagram, DevPanel) and icons.
- `viewer/` holds the 3D engine (`ifc.ts`, `fit.ts`) and also the help storyboards (`iso.ts`, `concepts.ts`), which are SVG concept diagrams with nothing to do with the viewer.
- `store.tsx` also holds `useMedia` and `NARROW`, which are generic utilities.

**The skill's red flags:** components over 200 lines are `store.tsx` (395), `ComparePanel.tsx` (314: CameraSync, MiniViewer, build loop and table in one file), `ViewerPanel.tsx` (270) and `DrawingPanel.tsx` (247). Container and presentation are mixed in every panel: each one calls `useStore()` and renders directly, so none of them can be reused or tested in isolation. TableView comes closest to a presentational component, but it also reads the store.

**The UI hierarchy (measured at 1440 × 800, `vp-1440.png`):**
- Rail 232 + left panel 320 + right panel 340 = 892 px of chrome, which leaves the workspace **548 px (38 %)**. The thing the app exists to show is the smallest region.
- The left panel stacks four unrelated concerns at the same level: Sub-projects (a visibility filter), Variants (version control), Inputs (the main control of a parametric app) and Elements (a model browser). Inputs, the primary control, comes third and shows **about 70 px** before the Elements section starts. Variants, a secondary workflow, takes the prime space.
- The second tile holds **15 tabs** (5 drawings, 8 tables, Checks, Compare, images) behind an overflow chevron. The active tab can sit in the overflow, so the tile shows Checks content under a tab strip that reads "Elevation · Section A–A".
- Compare is split in two. Its controller (the ticks and the Compare button) is in the left panel, its view is a dock tile, and its "Use these inputs" writes back into the left panel. The header summary and the Compare summary show the same numbers in two places.
- The toolbar mixes four scopes in one row: the window (side-panel switches), the workspace (Views, Reset layout), the 3D tile (Fit 3D) and the model (Rebuild, IFC, Bonsai).

### 1.2 A cleaner split: modules and how they talk

Model the app as **feature modules**. Each owns its state, its UI and its API calls, and exposes a small hook or command interface. The shell composes them. Cross-module traffic goes over three explicit channels instead of a shared bag.

```
                   ┌───────────── app shell (layout only) ─────────────┐
                   │ Rail · Header · Toolbar slots · SidePanels · Dock │
                   └───────────────────────────────────────────────────┘
                        ▲ registers views, toolbar items, side sections
 ┌──────────┐   ┌──────────────┐   ┌─────────────┐   ┌───────────────┐
 │ projects │──▶│ design       │──▶│ build       │──▶│ model         │
 │ (route)  │   │ (inputs,     │   │ (debounced, │   │ (IFC load,    │
 └──────────┘   │  values)     │   │  abortable) │   │  elements,    │
                └──────────────┘   └─────────────┘   │  properties)  │
                   ▲      ▲              │           └───────────────┘
        loadValues │      │ values       │ result          │ elements
                ┌──────────────┐         ▼                 ▼
                │ variants     │   views: 3D · drawings · tables · checks · compare
                │ (+ compare)  │   all read: result/model + selection, write: selection
                └──────────────┘
   cross-cutting: selection (GlobalIds, hover) · workspace commands · prefs (theme, sides) · integrations (bonsai)
```

**Suggested folder layout** (feature-first, as in the skill's "colocate everything related to a component"):

```
src/
  app/              App.tsx, Shell (frame), Rail/, Header/, Toolbar/ (slots), StatusBar/, SidePanel/ (+ Section)
  lib/              api/client.ts (request, ApiError, call log), storage.ts, format.ts, useMedia.ts, theme.ts
  features/
    projects/       useProjects, useRoute (hash ↔ project/tool), ProjectList (rail content)
    design/         DesignProvider (description, values, setValue, reset, complete, load), InputsPanel/, NumberField/
    build/          useBuild (debounce, abort, error, building) → BuildContext { result, building, error, rebuild }
    model/          ModelProvider: loads the IFC once per modelUrl (not inside a tile), exposes elements, info(guid), meshes
                    ElementsPanel/, PropertiesPanel/, PartsPanel/ (visibility)
    selection/      SelectionProvider (selection, select, clear), HoverProvider (already split)
    viewer3d/       engine/ (createScene.ts, ifcToThree.ts, fit.ts, CameraSync.ts), ViewerPanel/, MiniViewer/
    drawings/       DrawingPanel/, useSvgPanZoom.ts
    tables/         TableView/ (pure), TablePanel/, ChecksPanel/
    variants/       api.ts, VariantsProvider (list, current, save, remove), VariantsPanel/, ComparePanel/
    help/           HelpTip/, HelpModal/, Storyboard/, iso.ts, concepts.ts
    integrations/   bonsai/ (useBlenderStatus, BonsaiGroup), tools/ (ToolPage, ConnectionDiagram)
    workspace/      registry.ts (one ViewDef list: id, title, icon, component, when), Workspace.tsx, layout.ts,
                    useWorkspace() → { openView(id), resetLayout(), undoReset() }
  dev/              DevPanel
```

**Contracts between modules** (what replaces direct reach):
1. **Selection bus.** `useSelection()` returns `{ selection, select(ids, additive), clear() }` and `useHover()` returns `{ hover, setHover }`, each in its own context. Every view reads and writes only these. This is already the app's best idea ("the selection is GlobalIds", SPEC rule 2), so give it its own module.
2. **Workspace commands, not the dock.** `useWorkspace().openView("compare")`. Only `features/workspace` imports dockview. VariantsPanel and InputsPanel call `openView`. Toolbar calls `resetLayout()` and `undoReset()`. `dock` leaves the store.
3. **View-scoped commands.** For "Fit 3D" from the toolbar, either move the button into the 3D tile (it already has Fit, so the toolbar copy is a duplicate) or have viewer3d register a command (`commands.register("viewer.fit", fn)`) that the toolbar looks up by name. `viewRef` leaves the store.
4. **Model loading belongs to `model`, not to a tile.** A `ModelProvider` loads `modelUrl` once (`loadIfc`) and exposes `{ elements, info, scene objects }`. ViewerPanel and MiniViewer only add the provider's `THREE.Group` to their scene, or ask the engine for a fresh copy. Closing the 3D tile then no longer empties Elements and Properties (fixes 2.1), and Properties no longer depends on whether a tile is open.
5. **One view registry** (`workspace/registry.ts`): `{ kind, component, icon, title(params), list(project, result) }`. Workspace builds `components` from it, Toolbar builds the Views menu and icons from it, and Compare is one entry in it, so the `COMPARE_VIEW` copy goes away.
6. **Variants talk to design through two calls only:** `design.values` (read) and `design.load(values, provenance)` (write). Provenance (`current`) belongs to `variants`, not to the store.

**State tooling.** The skill's ladder puts "Context: theme, auth, locale (read-heavy, write-rare)" and "Global store (Zustand, Redux): complex client state shared app-wide". The app has the second kind of state (selection, values and the build change several times a second) inside the first kind of mechanism. There are two ways out:
- **Split contexts**, as above, each memoised. This needs no dependency and is enough here.
- **Or one store with selectors** (Zustand, about 1 KB; or a small `useSyncExternalStore` store, already the pattern in `DevPanel.tsx:8`). Components then subscribe to slices (`useStore(s => s.selection)`), and the 5-second Blender poll re-renders only the Bonsai dot.

**UI hierarchy changes** that follow from the modules:
- **Left = Design**: Inputs first, with a compact variant picker in its header ("From: Corner with a door v2 · changed · Save ▾"). The full variant list and versions move into a "Variants" dock view or a popover, next to Compare, where the comparing happens.
- **Right = Model**: Elements (browser) above Properties (inspector), the usual BIM-tool pairing, because both are about the model and the selection.
- **Sub-projects** become a layer filter in the 3D tile and drawings toolbar (that is what they do: show and hide).
- **Workspace groups by kind**: 3D | Drawings (5 tabs) | Tables (8 tabs) | Checks, instead of one group with 15 tabs. With the registry this is a `group` field per view kind in `defaultLayout`.
- **Toolbar scoped**: window controls at the ends, workspace (Views, Layout) in the middle, model actions (Rebuild, IFC, Bonsai) grouped and labelled; Fit stays in the 3D tile only.

**Migration order** (each step stands alone and is shippable):
1. `lib/` (storage, format, request), with no behaviour change.
2. `workspace/registry.ts` + `useWorkspace()`; remove `dock` and `viewRef` from the store.
3. Split the store into Projects, Design+Build, Model, Selection, Variants and Prefs providers. Each panel then imports only what it uses, and render counts drop (section 2.2).
4. `ModelProvider`: move `loadIfc` out of ViewerPanel (fixes 2.1). Extract `viewer3d/engine/createScene.ts` shared by ViewerPanel and MiniViewer.
5. Regroup folders feature-first, and split `ComparePanel.tsx` (CameraSync, MiniViewer, CompareTable, useCompareBuilds).
6. Rearrange the left and right panels as above.

---

## Part 2. Findings by severity

### High

**2.1 Elements and Properties depend on the 3D tile being open (model-only projects).** `ViewerPanel.tsx:226-233`, `store.tsx:157, 363-366`, `ElementsPanel.tsx:35-37`.
- *Problem:* `loadIfc` runs inside the 3D tile, and the tile pushes `setModelElements` and `setModelInfo` into the store. Nothing else loads the model.
- *Failure (measured on FZK-Haus):* close the 3D tab (it has a ×). Properties then shows only "Element", with no IFC attributes or property sets. Reload: the saved layout has no 3D tile, so the Elements panel shows "Loading the elements…" forever and nothing can be selected. Parametric projects lose the IFC property sets in Properties the same way.
- *Fix:* a `ModelProvider` that loads per `modelUrl` regardless of tiles (1.2 item 4). As a stopgap, make the 3D view non-closable (`api.addPanel({... , params, renderer:"always"})` plus hiding the tab's close action) or fall back to loading elements in the store when no viewer is mounted.

**2.2 One context re-renders the whole app on every change (measured).** `store.tsx:378-389`, `store.tsx:133-142`, `Workspace.tsx:147`.
- *Problem:* all 45 members are in one memoised value, so any change (the Blender poll, selection, a keystroke, `building` on and off) re-renders every `useStore()` consumer. `defaultRenderer="always"` keeps all 17 tiles mounted, so hidden tables and drawings re-render too. The Blender poll calls `setBlender(s)` with a new object every 5 s even when nothing changed.
- *Measured* (kitchen niche, default layout, React commit counting):
  - idle for 11 s: 2 poll commits, **1,170 component renders** (930 of them `CellText` in hidden tables)
  - one click in the element list: **591** renders
  - one valid keystroke in an input, through to a finished build: 4 commits, **2,357** renders
  - hover alone is fine (it re-renders only Viewer, Drawing and StatusBar), which confirms the hover split works.
- *Failure:* the cost grows with table rows times the number of tables. A project with Casa-ATO-sized schedules (1,376 elements) makes every keystroke and every click re-render thousands of cells. Typing lag and dropped frames while orbiting are the next symptoms. Every 5 s the app also does a full re-render while idle, and in Compare that re-runs the MiniViewer effects (L15).
- *Fix:* split the contexts or use selector subscriptions (1.2). Make `setBlender` keep the previous object when `reachable/port/server` are unchanged. Use `defaultRenderer="onlyWhenVisible"` for table, checks and drawing tiles (keep `always` for the 3D view, whose WebGL setup is costly). `React.memo` TableView rows keyed by `selection`-derived `marked`.

**2.3 Architecture: no module boundaries; the store is a god object and components reach across modules.** This is the user's concern. Full analysis, target structure and migration are in Part 1. Main evidence: `store.tsx:12-70`; `dock`/`viewRef` in global state (`store.tsx:38-40`); `VariantsPanel.tsx:5,12,45`, `InputsPanel.tsx:6-7,137`, `Toolbar.tsx:3,96-115`; the view registry spread over `Workspace.tsx:13-51` and `Toolbar.tsx:10`; duplicate scene setup in `ViewerPanel.tsx:37-133` and `ComparePanel.tsx:79-133`; `viewer/ifc.ts:5` importing from the store; four files over 200 lines.
- *Failure:* every new feature (the Variants work just added touched the store, three panels and Workspace) costs more than the last. Bugs like 2.1 appear because data ownership follows where code happened to be written. Nothing can be tested in isolation.
- *Fix:* Part 1.2.

### Medium

**2.4 Variants back end: concurrent saves lose versions or corrupt the file; concurrent creates overwrite.** `variants.ts:50-55, 79-86, 100-105`.
- *Problem:*
  - A save is read, modify, write with no lock.
  - Every write of a file uses the **same temporary name** `${file}.tmp`.
  - Create checks `existsSync` and then writes, without exclusive creation.
- *Failure:*
  - Two tabs, or the app and a script (Claude Code editing variants), save a version of `corner-2` at the same time. Both read v3, both append v4, and the last rename wins: one version is lost, and both clients were told 201 with v4.
  - Worse, A's `rename(tmp)` can move B's half-written tmp into place, leaving a truncated JSON. B's rename then fails with ENOENT (500), and the truncated file breaks the whole list (2.5).
  - Two creates with the same name both get id `corner-with-a-door`, and the second silently replaces the first.
- *Fix:*
  - Serialise per file with an in-process lock (`Map<string, Promise>` chain keyed by file path), which is enough for a single back end.
  - Use a unique tmp name (`${file}.${process.pid}.${randomUUID()}.tmp`).
  - Create with `writeFile(path, data, { flag: "wx" })` in the id loop, retrying on `EEXIST`.

**2.5 One unreadable variant file blanks the whole Variants section.** `variants.ts:43-47, 63-64`; front `store.tsx:234`, `VariantsPanel.tsx:87`.
- *Problem:* `readVariant` throws on bad JSON. That is a `SyntaxError`, not a `LabError`, so the client gets a bare `500 server error`. The list uses `Promise.all`, so one bad file rejects the request.
- *Failure:* the files are git-tracked and meant to be readable and hand-editable. After a merge conflict (`<<<<<<<` markers), a trailing comma or a truncated write (2.4), the panel shows "server error" and **no variants at all**, with no hint which file is bad.
- *Fix:* `Promise.allSettled`; return good variants plus `{ invalid: [{ id, error }] }` and show them as broken rows. Wrap `JSON.parse` to throw a `LabError(500, "variants/<f>.json is not valid JSON", msg)`.

**2.6 WebGL contexts: Compare all is not capped, hidden Compare keeps its contexts, and context loss is not handled anywhere.** `InputsPanel.tsx:136`, `VariantsPanel.tsx:31` (caps at 6), `Workspace.tsx:147`, `ViewerPanel.tsx:39`, `ComparePanel.tsx:81`.
- *Measured:* Compare all on the corner option gives 5 MiniViewers plus the main 3D view = **6 live WebGL contexts**. After switching the Compare tile to another tab, all 6 stay alive (`defaultRenderer="always"`).
- *Problem:* Chrome drops the **oldest** context beyond 16, and Safari's limit is lower. "Compare all" builds one column per choice with no cap. No component listens for `webglcontextlost`.
- *Failure:* a choice input with 16 or more options (or 8 or more in Safari), or Compare plus a second app tab, makes the browser silently kill the main 3D view's context. It goes blank, with nothing in the UI and no way back except a reload.
- *Fix:*
  - Cap Compare all at 6 like the ticks (or page the columns).
  - Unmount MiniViewers while the Compare tile is hidden (`onlyWhenVisible` for that view).
  - Better: render all columns with **one** renderer and scissor viewports, or one offscreen renderer that blits to 2D canvases.
  - Add `webglcontextlost` / `webglcontextrestored` handlers that show "3D view lost its graphics context — Reload view".

**2.7 Builds are not cancelled on the server and have no concurrency limit.** Front `store.tsx:253-277`; back `routes.ts:68-108`, `python.ts:12-33`.
- *Problem:* the front end aborts the fetch, but Express never watches `req.on("close")`, so `uv run python` keeps going to completion. Every pause over 300 ms while typing starts a new build. Compare adds its own builds while the main build runs. Nothing limits how many Python processes run at once.
- *Failure:* typing "1200" in a depth field with short pauses starts up to 4 full Python builds (each a few seconds with IfcOpenShell). Add a Compare all of 5 and that makes up to 9 Python processes. The fan spins up, the newest build (the one wanted) waits for CPU, and the loading line runs for many seconds.
- *Fix:* a small job queue in the back end (concurrency 1–2, newest first) that drops queued jobs whose requests have closed. Kill the child (`child.kill()`) when the only waiting request closes (the `running` map would need a waiter count). On the front end, raising the debounce to about 500 ms for number fields, or building on blur/Enter for large steps, would also help.

**2.8 Live regions fire on every keystroke, and an assertive alert interrupts typing.** `InputsPanel.tsx:53` (`role="alert"` on the range error), `InputsPanel.tsx:92` (`role="status"` change count), `VariantsPanel.tsx:66` (`role="status"`), `StatusBar.tsx:11` (`role="status" aria-live="polite"` around the build id and check line).
- *Failure:*
  - A screen-reader user types 250 into a field with a 200–900 range. After "2" the alert interrupts with "200 to 900". After "25" it fires again.
  - Each finished build announces "build 151b2efb IFC4: 0 issues, 76 triangulated, 0 failed (lab.ifc check)".
  - The Variants and Inputs counters announce as well.
  - That makes four announcements per keystroke cycle (checklist: "dynamic content changes announced" means relevant changes, not every repaint).
- *Fix:*
  - Make the range error `aria-live="polite"` and show it on blur or after the debounce, not per keystroke. It is already linked with `aria-describedby`, which is enough while focused.
  - Move the build id out of the live region and announce only state transitions ("Build failed: …", "Checks now fail").
  - Drop `role="status"` from the change counters.

**2.9 Bundle: 4.96 MB of JS loaded up front (763 kB gzipped) plus 1.72 MB of wasm.** `viewer/ifc.ts:2-3`, `main.tsx:4`, `ToolPage.tsx:2`.
- *Measured:* see section 3 for the sizes. Vite warns about the chunk size. `web-ifc-api.js` alone is 6.1 MB unminified (its IFC schema classes), and it, three and marked are all in the one entry chunk. The whole dockview stylesheet (161 kB, every theme) is imported.
- *Failure:* first paint waits for about 5 MB of JS to parse even for a Tools page or before any project is chosen. This hurts on a cold cache and on the planned online deployment (SPEC 7, item 7). SPEC open item 8 already notes this.
- *Fix:*
  - `const { loadIfc } = await import("./viewer/ifc")` inside the model loader (or ModelProvider), and lazy-load the 3D view (`React.lazy` for ViewerPanel and ComparePanel). three then moves out of the entry chunk too.
  - Load `marked` lazily in ToolPage.
  - Import only the dockview base CSS and the one theme in use, if the package exposes it; otherwise copy the needed rules.

**2.10 The layout gives the content the least room and buries the primary control; there is no small-screen behaviour.** `App.tsx:41-80`, `SidePanel.tsx:12,26`, `styles.css` (no layout media queries except `NARROW` logic in JS).
- *Measured:*
  - At 1440 px, the workspace is 548 px wide, the Inputs section shows about 70 px, and 15 tabs share one tile.
  - At 1024 and 768 px, the left panel keeps 320 px. At 768 px the workspace is 366 px wide, and the header and toolbar wrap to 121 + 67 px.
  - At **320 px the workspace is 0 px wide**: the left panel (320) takes the whole width, the header is 296 px tall and one toolbar control sits off-screen.
  - There is no horizontal page scroll at any width.
- *Failure:* on a laptop at 1280–1440 px, the Inputs are hard to reach and the 3D view is narrow. On a tablet the workspace is unusable. The skill asks for checks at 320/768/1024/1440. A desktop-first tool may decide to support only ≥ 1024, but it should say so and degrade gracefully.
- *Fix:*
  - The hierarchy changes in 1.2 (Inputs first, Elements moved right, Sub-projects to the tile, grouped tiles).
  - Below 1024 px, make the side panels overlays (drawers over the workspace) instead of columns.
  - Below 768 px, show one tile at a time (dock maximised) with the panels as sheets.
  - Clamp the side-panel width to a share of the window (`min(320px, 30vw)`).

**2.11 No lint or tests, and hook dependency lists are silently incomplete.** There is no ESLint config in `workbench-front`, and `package.json` has no test script.
- *Problem:* without `react-hooks/exhaustive-deps`, the deliberate omissions can't be told apart from mistakes:
  - `Workspace.tsx:115` (uses `project`)
  - `Workspace.tsx:131` (`project.id`, `setDock`)
  - `ViewerPanel.tsx:133, 179, 251` (`project`, `setModelInfo`, `setModelElements`, `paint`)
  - `ComparePanel.tsx:133, 168, 210` (`label`, `sync`, `built`)
  - `DrawingPanel.tsx:91, 220`
  - `Toolbar.tsx:74` (`closeMenu`)
  - `SidePanel.tsx:29` (`key`)
  - `ToolPage.tsx:24` (`t`)
- *Failure:* the next change to any of these effects reads a stale `project` or handler without warning. The keyed `ProjectDock` currently hides most of them.
- *Fix:* add `eslint` + `eslint-plugin-react-hooks` (and `jsx-a11y`) as dev dependencies with a `lint` script; mark intentional omissions with a comment and a disable. Vitest + Testing Library for the pure parts first (`fitBox`, `CameraSync`, values `complete`, `viewsFor`, the variants routes with a temp dir).

**2.12 Compare fits the camera to whatever loaded first and never refits.** `ComparePanel.tsx:59-66, 113-120`.
- *Problem:* `loaded()` fits once, to the union of the boxes loaded **so far**. When the other columns arrive it only copies the camera, and the ResizeObserver doesn't refit.
- *Failure:* when the first column to load is the smaller option (say "open bin") and a later one has a taller corner tower, the later one is cropped at the top. Maximising the Compare tile (double-click) keeps the old framing. The SPEC says the fit should cover all columns.
- *Fix:* refit (union) on every `loaded` until the user moves a camera (a `moved` flag like ViewerPanel's), and on resize while not moved.

### Low

**L1. "x" is replaced inside any word.** `ComparePanel.tsx:180`, `InputsPanel.tsx:11`. `String(v).replace(/x/g, " × ")` turns a choice like `box`, `flex` or `mixed` into "bo × ". Fix: `/(\d)\s*x\s*(\d)/g`, i.e. only between numbers.

**L2. The range message reads "null to 900".** `InputsPanel.tsx:28-29`. When only one bound is set, the message prints `null`. Fix: "at least 200" / "at most 900" / "200 to 900".

**L3. The Dev Panel stops updating after 200 calls.** `DevPanel.tsx:8` uses `calls.list().length` as the snapshot. `api.ts:57-58` unshifts and pops at 200, so the length stays 200 and React never re-renders. Fix: keep a version counter in `calls` and use it as the snapshot.

**L4. The CADCraft status is fetched once, while the page says "Checked every 5 seconds".** `ToolPage.tsx:23, 46`. It also uses raw `fetch` with no `r.ok` check, and `api.doc` (`api.ts:72-76`) bypasses `request()`, so neither shows in the Dev Panel and their errors are shaped differently. Fix: poll both statuses in one `useIntegrationStatus` hook through `request()`.

**L5. localStorage is used unguarded outside the store's helpers, and written on every frame.**
- *Unguarded calls:* `SidePanel.tsx:5, 29, 99, 103`, `InputsPanel.tsx:71`, `Workspace.tsx:75, 105, 111, 121`, `Rail.tsx:18, 24`, `store.tsx:351, 354` (in `setTheme`, right after using the safe `write`). A storage exception (quota, storage disabled) throws inside an event handler or a dockview event and breaks that action.
- *Writes per frame:* `SidePanel.tsx:29` writes on every pointer move while resizing, and `Workspace.tsx:121` serialises the whole layout on every layout event during a sash drag.
- *Fix:* one `lib/storage.ts` with read/write/remove helpers that never throw, and write on pointer-up or debounced.

**L6. The loading line and the Rebuild button flicker between keystrokes.** `store.tsx:275`: cleanup sets `building` to false, and it turns true again only after the 300 ms debounce. While a build is running and the user types, the line stops for 300 ms and Rebuild becomes clickable. Fix: set `building` when the debounce starts, or keep a separate `pending` flag.

**L7. The selection keeps GlobalIds that the new build no longer has.** No pruning of `selection` when `elements` change (`store.tsx:363-376` only handles `pendingSelect`). For example, change `n_brackets` from 5 to 4 with the fifth bracket selected: Properties shows the raw GlobalId as its heading, "1 selected" stays, and "To Bonsai" sends an id Bonsai can't find. Fix: filter `selection` against the new `elements` in an effect.

**L8. Panel state survives a project switch.** `App.tsx:41-80`: the side panels are not keyed by project, so `VariantsPanel` keeps `picked`, `open` and `form`, and `ElementsPanel` keeps its filter. The Compare button can count ticks from the previous project (`VariantsPanel.tsx:31, 131`). Fix: `key={project.id}` on the side panels' content, as `ProjectDock` already does.

**L9. "Undo the reset" doesn't restore where the inputs came from.** `InputsPanel.tsx:94` restores the values, but `resetValues` (`store.tsx:294-297`) had cleared `current`. After undo the panel says "Inputs not saved as a variant" although the values equal Corner 2 v1, and "Save version" is gone. Fix: keep `current` in the undo snapshot.

**L10. Save and delete results land in whichever project is current; a failed delete is silent.** `store.tsx:306-323`. After `await`, `setVariants` and `markCurrent` act on the *current* project. Switching projects mid-request puts project A's variant in project B's list and writes `workbench.variant.B = A's id`. `VariantsPanel.tsx:108-109` calls `removeVariant` without `await` or `catch`, so a 404 (file removed by `git checkout`) becomes an unhandled rejection with no message. Fix: capture `project.id` before the await and ignore the result when it changed; catch and show the error.

**L11. Table rows: `aria-selected` on `<tr>` without a grid role; rows are tab stops with no role.** `TableView.tsx:47-63`. `aria-selected` is not allowed on a plain table row, and a screen reader announces a focusable row without saying it can be activated. Fix: `role="grid"` with row and gridcell semantics (with arrow-key navigation), or a `<button>` in the first cell that carries the selection action, with `aria-pressed`.

**L12. Heading order and landmark names.**
- *Heading order:* the DOM order is h2 (rail "Parametric", "Models", "Tools") → h1 (project) → h3 ("Shelves", "Bench and corner" in Inputs, `InputsPanel.tsx:107`) → h2 (Checks). The h1→h3 jump skips a level, and the h2s come before the h1.
- *Landmarks:* the rail `nav` (`Rail.tsx:52`) has no label, and `aside` and `rail-mini` both use "Projects".
- *Fix:* side-panel titles as h2 (`SidePanel.tsx:69` is a `span`), input part titles as h3 under them, the rail group headings as h2 inside a labelled `nav aria-label="Projects"` (the aside label can go).

**L13. In the Views menu, activating a ticked item doesn't untick it.** `Toolbar.tsx:96`. `menuitemcheckbox` with `aria-checked` promises a toggle, but activating an open view only focuses it. Fix: `role="menuitem"` with "(open)" in the name, or make it toggle (close the panel).

**L14. Tab can leave the help dialog.** Measured: the second Tab from the dialog's title went to `body`. This is native `<dialog>` behaviour (focus may go to the browser UI), so it is acceptable, but the checklist asks that modals trap focus. If strict trapping is wanted, wrap Tab between the first and last focusable elements.

**L15. MiniViewer recomputes visibility and styles on every Compare render.** `ComparePanel.tsx:247` builds `new Map(...)` for `partOf` inside the render loop, so `useEffect(visibility, [hidden, partOf])` (`:144`) runs on every Compare render, for each column. It walks every mesh and calls `getComputedStyle` twice. With 2.2 that happens at least every 5 s. Fix: memoise `partOf` per result (it is derived from the build, so compute it once in `useCompareBuilds`).

**L16. The Bonsai message timer isn't reset.** `BonsaiGroup.tsx:14-17`. A second action within 7 s has its message cleared early by the first timer. Fix: keep the timeout id in a ref and clear it before setting a new one.

**L17. Ticking a 7th Compare entry silently unticks the oldest.** `VariantsPanel.tsx:31` (`slice(-6)`). Fix: disable unticked boxes at 6 with a note "Up to 6".

**L18. The watermark is a new component type on every render.** `Workspace.tsx:149` defines an inline arrow as `watermarkComponent`. Each render passes a new type, which dockview may remount. Fix: define it once outside, reading the store inside.

**L19. DrawingPanel internals.**
- The zoom buttons fake a `KeyboardEvent` to reuse `onKey` (`DrawingPanel.tsx:240-241`). Extract `zoom(f)`.
- `shapes()` runs `getBBox` on every shape and sorts on **every** key press, including keys it ignores (`:130`).
- The pan/zoom logic (`:147-220`) is a reusable `useSvgPanZoom` hook in waiting.

**L20. Saved layouts restore tiles for views the build no longer makes, and never add new ones.** `Workspace.tsx:100-115` lays out once. A later build that adds a table (a new sub-project) only exposes it in Views. A saved layout with `table:old-id` shows "This build has no such table" until it is closed. Fix: after each result, close panels whose id is not in `viewsFor`, or mark them as such. Optionally add new views to their kind's group.

**L21. The back end accepts any values in a variant.** `variants.ts:18`. Keys and values are checked for shape but not against the project's params (range, choices). A saved version can hold values that later fail to build (422 on load). Also, `at` is not validated as an ISO date (`:19`), so a hand-edited `"at": "yesterday"` renders "Invalid Date" (`VariantsPanel.tsx:9`). Fix: validate against `describe` on save, or at least flag unknown keys; `z.string().datetime()`.

**L22. No Host or Origin check on the back end.** `server.ts:7-11`. The server is bound to 127.0.0.1, which blocks other machines, and JSON requests need a CORS preflight, which blocks ordinary cross-site writes. A DNS-rebinding page could still reach `127.0.0.1:4200` and create or delete variant files, or open models in Bonsai. Fix: reject requests whose `Host` is not `127.0.0.1:4200`/`localhost:4200` (and `Origin`, when present, not the dev server's).

**L23. Pruning can delete a build a client is about to use.** `routes.ts:95, 111-119`. `prune` runs after each new build and removes the oldest directories by mtime. A Compare column whose result was served from cache (the mtime isn't touched) can lose its IFC before the MiniViewer fetches it, giving "The model did not load". This is rare with 40 kept. Fix: `utimes` the directory on a cache hit.

**L24. Hash routing replaces history, so Back doesn't return to the previous project.** `store.tsx:230` uses `replaceState` on each project open from the rail (`openProject` pushes only when leaving a Tools page). Fix: `pushState` on user-initiated project switches.

**L25. MiniViewers keep their IFC models open in the wasm heap for no use.** `ComparePanel.tsx:151-160` and `ifc.ts:113-148`. The `info()` closure keeps `CloseModel` from running until unmount, and Compare never reads properties. Six models stay in the single web-ifc heap. Fix: a `loadIfc(url, signal, { keepOpen: false })` option that closes the model after streaming.

**L26. The Compare result cache is never invalidated.** `ComparePanel.tsx:187, 199`. `built` is keyed by values only. After an edit to `build.py`, the open Compare keeps showing old results, while the main view (whose back-end key includes the code stamp) shows new ones. Fix: key by the back end's `build` id, or clear on Rebuild.

**L27. Coupled to Python text.** `TableView.tsx:25` finds the link column by the header text `"Where"`. Fix: a `link_col` index in the table schema.

**L28. No spacing scale.** `styles.css` has colour tokens (good), but its spacing values are raw pixels: 212 `px` occurrences, including off-scale values like `7px 18px 7px 16px` and `6px 10px`. The skill asks for a consistent scale. Fix: `--space-1…6` tokens and replace the values over time.

### Info

**I1. `innerHTML` and `dangerouslySetInnerHTML` without sanitising.** `DrawingPanel.tsx:76`, `ToolPage.tsx:79` (marked output), `Storyboard.tsx:31`. All three sources are trusted (the lab's own Python, docs in the repo, the app's own SVG engine). If drawings ever include user text (variant names or notes in a title block), sanitise with DOMPurify or build the SVG with text nodes.

**I2. Inline styles.** Two, both dynamic (`ComparePanel.tsx:243` grid columns, `SidePanel.tsx:67` width). Acceptable.

**I3. `tsconfig.json`** has `strict`. `noUncheckedIndexedAccess` would catch the `versions[length-1]` and `rest[0]` style accesses (`store.tsx:310`, `Workspace.tsx:64`).

---

## Part 3. Type check and build

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | **Pass**, 0 errors (1.5 s) |
| `npm run build` (`tsc --noEmit && vite build`, `--outDir` set to the scratchpad) | **Pass**, 60 modules, built in 414 ms; one warning: chunk larger than 500 kB |

Bundle:

| File | Size | Gzip |
| --- | --- | --- |
| `index-*.js` (single chunk: React, dockview, three, web-ifc API, marked, app) | **4,964.42 kB** | **763.45 kB** |
| `web-ifc-*.wasm` | 1,721.83 kB | 630.66 kB |
| `index-*.css` (dockview's full 161 kB stylesheet + app) | 168.91 kB | 18.12 kB |
| Archivo woff2 (latin, latin-ext, vietnamese) | 90.10 + 86.24 + 34.46 kB | — |
| `index.html` | 0.93 kB | 0.55 kB |

No lint and no tests exist, so neither could be run (2.11).

Runtime checks (Playwright, Chrome, 1600 × 1000 unless stated):
- **Console:** 0 errors and 0 warnings across load, the dialog, the menu, Compare, 3 project switches and 4 viewport sizes.
- **Labels:** 0 buttons without a name, 0 inputs without a label.
- **Focus rings:** all 90 tab stops showed a visible ring. Number inputs show it on their wrapper (`:focus-within`).
- **Help dialog:** focus starts on the title, Escape closes it, and focus returns to the summary button. Tab can leave to the browser UI (L14).
- **Views menu:** opens with 17 items and closes with Escape.
- **Compare all (corner):** 5 columns, 6 WebGL contexts, all kept while the tile is hidden (2.6).
- **Viewports:** no horizontal page scroll at 320, 768, 1024 or 1440. The workspace measured 0 / 366 / 622 / 548 px wide (2.10).
- **Re-renders:** see 2.2.
- **Closing the 3D tile** (model-only project): Elements stuck on "Loading…" after reload (2.1).

---

## Part 4. What is sound

- **Types and build:** strict TypeScript passes clean, and the production build works.
- **The build pipeline:** a 300 ms debounce, an `AbortController` per build, and the `valuesFor` guard so one project's values are never built or saved under another's name (`store.tsx:145-147, 253-277`). The back end dedups parallel identical builds (`running` map) and puts the code's mtime into the cache key.
- **Hover is isolated:** in its own context. Measured: hovering re-renders only Viewer, Drawing and StatusBar.
- **Resource hygiene:** WebGL renderers are disposed with `forceContextLoss`. Models, materials and geometry are disposed. Model loads are aborted on change. Closed models answer `null` to `info()` (`ifc.ts:113-116`), so stale property reads can't hit a reused id. The dock is keyed per project, which avoids disposed-API errors.
- **Selection as GlobalIds,** shared by every view, with `?select=` deep links. This is the right backbone for a modular split.
- **Accessibility work is real:**
  - skip link
  - focus rings on every control
  - menu-button pattern with arrows, Escape and focus return
  - theme radiogroup with roving tabindex
  - splitter with `role="separator"`, value attributes and keys
  - drawing keyboard navigation with an announced element
  - help dialog with labelled title and focus return
  - tooltip with `aria-describedby` that dismisses on Escape (WCAG 1.4.13)
  - pass/fail shown by a dot plus text, never colour alone
  - `prefers-reduced-motion` handled
  - icon buttons labelled
- **States:** empty, loading and error states exist in almost every panel ("No rows in this build", "This build has no elements", "Building the first version…", the failed-build watermark, the model load error, the variants error banner, "Nothing to compare yet" with instructions).
- **Design system:** colour tokens with light and dark themes, documented contrast choices (`--control` 3:1, `--muted` 4.5:1 at 11 px), one accent with four documented meanings, dockview mapped onto the tokens, almost no inline styles, and no "AI aesthetic" (no gradients, purple, oversized cards or shadows).
- **Back-end path safety:** project and variant ids are checked against strict patterns before any `path.join` (no dots or slashes; an encoded `%2F` is decoded by Express and still rejected). Files are served only from fixed folders with fixed extensions. Bodies are capped at 100 kB and checked with zod. The server binds to 127.0.0.1 only. Variant files are written whole and renamed, which is atomic for a single writer, with sorted keys for readable git diffs. Blender gets fixed scripts with JSON-literal arguments, never request code.
- **Docs:** SPEC.md keeps a change log and lessons that explain most of the non-obvious code (`scrollIntoView`, mirrored models, `all: unset` focus loss), which made this review faster.

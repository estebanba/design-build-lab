# workbench

The lab's one app: it opens every project in `projects/`. A project with an IFC in its `models/` opens in the 3D viewer with its element list, properties and Bonsai's drawings; with an `analyse.py` it also gets tables, checks and a summary read from the model (the kitchen niche, since 2026-12-24: the design lives in Bonsai, decision B1). A parametric project (one whose `build.py` defines the workbench interface) gets an inputs form and rebuilds on every change; there is none at the moment, the machinery stays.

Status: **first version working** (2026-12-18; layout reworked and sub-projects added 2026-12-19). Local only (127.0.0.1), no login, no database. The kitchen niche was the first parametric project (2026-12-18 to 12-24) and is now a model with an analysis; Casa ATO, the sample apartment and FZK-Haus open as models, the bench rig too, with its analysis. Screens, rules, API and the change log: [SPEC.md](SPEC.md).

## Run

Needs Node 22+ (tested on 24.1), npm, and the lab's Python through `uv` (`uv sync` at the repo root).

```bash
cd apps/workbench
(cd workbench-back && npm install) && (cd workbench-front && npm install)   # once
./dev.sh          # back end :4200, front end :5430; Ctrl+C stops both
./dev.sh stop     # frees the two ports if something was left running

(cd workbench-front && npm run lint && npm test && npm run build)   # lint, unit tests, type check and build
(cd workbench-back && npm test && npm run typecheck)                # the variants API against a temporary folder
```

Open http://127.0.0.1:5430. `#/<project>` opens a project, `#/<project>?select=<GlobalId>,<GlobalId>` also selects those elements once the model has loaded (so another tool can point at elements), and `model=<file>` picks which of the project's models to show. An id without geometry selects what it stands for (a stair its flights, a storey what it contains). ids-review's report links its issues this way.

**Analysis of a model.** A project that opens as a model can have an `analyse.py` with `analyse(ifc_path) -> {tables, checks, summary}`: the app shows them in Sheets, Checks and the header, read from whatever model the project has (made in Bonsai, say). An outside folder names its script in the allow-list (`"analyse": "sandbox/bench-rig/analyse.py"`). See `sandbox/bench-rig/`.

**Models from outside the lab.** Another repo's models open as a project when they're listed in `local/workbench-external.json` (git-ignored: the paths are this machine's): `{"clinic": {"title": "Medical-Dental Clinic", "subtitle": "…", "models": "~/GitHub/ids-review/models"}}`. Nothing else outside the repo is served. They open as models; their drawings are Bonsai's (see Drawings below), which needs the IFC rewritten, so the Clinic has none yet.

| Part | Port | Stack |
| --- | --- | --- |
| `workbench-back` | 4200 | Express 5, TypeScript, zod; runs `uv run python -m lab.workbench` |
| `workbench-front` | 5430 | Vite 8, React 19, TypeScript, dockview, three.js, web-ifc; Archivo |

## How it fits together

```
browser (5430)                    workbench-back (4200)            the lab's Python
React, dockview windows  --/api-->  src/routes/: projects,  --spawn-->  uv run python -m lab.workbench
3D: web-ifc + three.js              build (+ cache in .cache/),         list | describe | build
2D: the build's SVG                 files, variants,                    projects/<name>/build.py: WORKBENCH, workbench()
                                    integrations, docs, drawings,    analyse <project> --file <ifc>
                                    analysis      --spawn-->  Blender MCP: Bonsai (open, select, make drawings)
```

1. The Python does all design, checks, drawings and IFC writing. The app adds no engineering of its own.
2. A build from the app goes to `workbench-back/.cache/<project>/<hash>/` (git-ignored), never to the project's own `shop/` or `models/`. `build.py` run by hand still writes those, unchanged.
3. Same project, same inputs and same code: the same build, served from the cache. Editing `build.py` or anything in `src/lab/` changes the key.
4. **Variants**: named sets of inputs, saved from the left panel as versioned JSON in `projects/<name>/variants/` (tracked, so commit them like code). **Compare** shows several side by side, each with its own 3D view on one shared camera, plus the summary and the inputs that differ; **Compare all** next to a choice input builds every choice. See [SPEC.md](SPEC.md) section 2c.

## The front end as modules

Since the 2026-12-21 review ([reviews/2026-12-21](reviews/2026-12-21/README.md)) the front end is split by module, each owning one slice of state and one part of the screen:

```
src/
  main.tsx, styles.css
  app/        the shell: App (regions), Providers (nesting), Header, Toolbar, StatusBar, Workspace (dockview),
              prefs.tsx (theme, side panels), commands.tsx (useWorkspace: show, reset, fit3d)
  core/       api.ts, types.ts, storage.ts (every localStorage read and write)
  ui/         SidePanel and Section, icons, MaximizeAction
  modules/
    project/       state.tsx (useProject), Rail
    design/        state.tsx (useDesign: inputs, decided design, variants, undo and redo), InputsPanel, DesignBar
    build/         state.tsx (useBuild: debounced build, buildOnce)
    model/         state.tsx (useModel: the loaded IFC, elements, selection, hover, hidden sub-projects), ifc.ts
    views/         viewer3d/, drawings/, sheets/, images/: show the model and the build, emit select and hover
    inspect/       ElementsPanel, PropertiesPanel, PartsPanel
    outcome/       ChecksPanel
    compare/       state.tsx (useCompare, openCompare), ComparePanel
    edit/          edit.ts (grips, drag values, moves), state.tsx (useEdit: the drag's preview, shared by the views)
    help/          HelpTip, HelpModal, Storyboard and their diagrams
    integrations/  Blender poll, Bonsai, Tools pages, Dev panel
```

Rules:

1. A component reads only the hooks it needs (`useDesign()`, `useModel()`, …), so it re-renders only when those slices change. Components without props are wrapped in `memo`.
2. Providers nest in dependency order (`app/Providers.tsx`): a module's state may read the modules outside it, never the ones inside.
3. Only `app/Workspace.tsx` and `app/commands.tsx` touch dockview; everything else asks `useWorkspace()` or `openCompare()`.
4. A new module gets a folder under `modules/` with its `state.tsx` (if it has state) and its components.
5. A new kind of workspace view adds a `view.ts` to its module and one line to `app/views.ts`.

## Make a project parametric

Add to its `build.py` (see `projects/kitchen-niche/seed/build.py`, section "workbench app"; it is no longer at the project's root, so the app doesn't list it as parametric):

1. `WORKBENCH = {"title", "summary", "params": [...]}`: each input has `key`, `label`, `group`, `unit`, `step`, `min`, `max`, `note`, `type` (`number` or `choice`), `choices` and `default` (the decided value).
2. `workbench(values: dict, out_dir: Path) -> dict`: builds into `out_dir` and returns `elements`, `tables`, `checks`, `drawings`, `summary`, `notes` and `model` (the IFC file name). Helpers: `lab.workbench.row`, `table` (with `link_col` for the column that shows each row's link), `stat` (a summary value as a number, unit and limit; the app formats it), `ortho_svg`. Refuse bad input with `ValueError("message for the user")`.
3. Optional **sub-projects**: `parts: [{id, title}]` in `WORKBENCH` and in the result, `part` on each input and each element (`FurnitureModel.element(..., part=...)`, which also writes an `IfcGroup`). The app then groups the inputs by sub-project and lets you show or hide each one in 3D and the drawings.
4. **Bonsai**: nothing to add: every project's model can be opened in Bonsai from the toolbar, and selections move both ways by GlobalId (needs Blender with the MCP add-on server started). A parametric project can also be edited there: Model, Edit in Bonsai opens a working copy, and Bring changes back turns what you moved into input values (needs `GRIPS`, `NS` and `_boxes_of` in `build.py`, as for drag editing). See [SPEC.md](SPEC.md) section 2b.
5. **Editing in the views** (optional): name the elements you grab to change an input (`GRIPS` in `projects/kitchen-niche/build.py`), and return `handles=lab.workbench.handles(boxes_of, values, GRIPS, guid_of, params)`, where `boxes_of(values)` runs the build's element code against `lab.furniture.ifc.ShapeRecorder`. Give each drawing that is a view its `axes` (`"xz"`, `"yz"`). See [SPEC.md](SPEC.md) section 2d.
6. **Help**: give a summary item a `help` id and add the entry to the result's `help` (tooltip sentence, modal sections, this build's numbers, and a 3D diagram's data). See [SPEC.md](SPEC.md) section 2a.
6. **Drawings of a model** come from Bonsai (2026-12-24): the drawings set up in the IFC (Bonsai's Drawings panel) are made by Bonsai into `drawings/` next to the IFC, and the app shows those SVGs, linked by `ifc:guid`. **Model, Make the drawings in Bonsai** asks Bonsai to make them, with the model open there; a model without drawings first gets a standard set (a plan per storey, two sections, frames fitted to the building; `src/lab/blender/drawings.py`), saved into the IFC. Change or add drawings in Bonsai, as in Revit's views.
7. **Images**: pictures and drawing exports in the project's `images/` or `drawings/` (PNG, JPEG, WebP, SVG, PDF) open as tiles. They stay git-ignored where the repo ignores them; the app serves them locally only.

The interface is described in full in `src/lab/workbench/__init__.py` and [SPEC.md](SPEC.md) section 4.

## Known limits

1. No parametric project at the moment (the kitchen niche moved to Bonsai, 2026-12-24). A model project's drawings are Bonsai's own SVGs: they exist only once the model has drawings set up and Bonsai has made them (Model, Make the drawings in Bonsai, with the model open there). A model rebuilt by its script (Casa ATO) loses the drawings set up in it; make them again after a rebuild.
2. Editing in the views changes inputs only, one at a time, through the grips a project names (ten in the kitchen niche). There is no free moving of elements, and nothing for models that come from CAD yet. Untested on touch screens.
3. Each build starts a Python process (about 0.4 s plus the model check). Fine for furniture; a large model would want a long-running Python worker.
4. The front end loads about 0.7 MB first; three.js and web-ifc (about 4 MB and a 1.7 MB wasm) follow with the first 3D view or model.
5. Tested in Chrome (headless and desktop) and in WebKit, Safari's engine (Playwright, 2026-12-23: model, drawings, typing, undo, dragging). Firefox 162 too (Playwright, 2026-12-23, the same flows).

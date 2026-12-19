# workbench: spec

Stand: 2026-12-18. Update this file in the same commit as every change to the app (docs/03_CONVENTIONS.md section 5). Decisions behind it: [01_DECISIONS.md](../../docs/01_DECISIONS.md) section D.

## 1. Purpose

One app for the whole lab, not one per project: the same viewer, drawings, tables and (later) rendering serve furniture, interiors and architecture. A project joins by having an IFC (viewer only) or by implementing the workbench interface in its `build.py` (parametric). The niche shelving is the first parametric project because it already produced everything the app shows from one script.

## 2. Screens and layout

One page in a fixed frame the height of the window. Nothing scrolls except the contents of a window.

1. **Rail** (left, 232 px, collapsible to 52 px; remembered): the name "workbench", the projects in two groups, **Parametric** and **Models**, each with its title and the first sentence of its README status line. The current project has a red rule on its left edge. At the foot: theme (light, dark, follow the system) and the version.
2. **Header**: the project's name (Archivo 760 at 125 % width, as Locus's statement) and its subtitle (the README H1 after the colon). On the right, for a parametric project, the build's summary: checks, sag, bracket droop, cost, board. A failing value is red with a red dot. A thin red line along the top runs while a build is under way.
3. **Toolbar**, always in this order: Views (menu: every view the project offers, ticked when open; picking one opens it or brings it to the front), Reset layout | Fit 3D, Rebuild (parametric) or the model choice (a model-only project with several IFCs), IFC download | the selection count with × at the right end, only while something is selected.
4. **Workspace**: windows docked like Revit's (dockview): drag a tab to split, stack or float it; drag the gaps to resize. The arrangement is kept per project in the browser (`workbench.layout.<project>.v1`); Reset layout restores the default:
   - parametric: Inputs over Properties and Elements (tabs) on the left; 3D in the middle; Elevation, Section A–A and Cutting plan as tabs on the right; Cut list, Shopping list, Positions and Checks as tabs under the 3D view;
   - model only: Elements over Properties on the left, 3D filling the rest.
5. **Status bar**: the build id and the lab's model check (`IFC4: 0 issues, 39 triangulated, 0 failed`), or for a model the file and the number of elements with geometry; on the right the element under the pointer and the selection count. A build error replaces the left side, in red.
6. **Dev Panel** (development only): Alt+Shift+D opens it on the right, 440 px. Every back-end call, newest first, with status and duration; a click shows the answer's JSON. Quieter than the page.

### Views

| View | What it shows | Selection |
| --- | --- | --- |
| Inputs | The project's inputs, grouped as in `build.py`, with units and limits. A changed input has a red dot and a "decided: …" link back. "Decided values" resets all. Typing rebuilds 300 ms after the last change; an out-of-range value is marked and not sent | – |
| 3D | The IFC via web-ifc and three.js, with thin edges. Drag orbits, right-drag pans, wheel zooms. Fit, Front, Side, Top. The camera stays put between builds of the same project | Click picks, Shift adds, a click on empty space clears; the element under the pointer is tinted |
| Drawings | The build's SVGs: front elevation, a section through the first bracket, the cutting plan. Wheel zooms at the pointer, drag pans, double-click fits; the zoom is kept across rebuilds that don't change the sheet's extent | Click picks, Shift adds; pieces on the cutting plan are linked to their shelf |
| Tables | Cut list, Shopping list (with links to the shops), Positions | A row stands for its elements: click selects them, Shift adds; rows of selected elements are marked |
| Checks | Shelf sag and bracket checks (pass or fail with the numbers), the lab's model check, the assumptions to confirm | As tables |
| Properties | One element: class, tag, material, size and position, the product (maker, spec, shop, price and how sure), then every property set read from the IFC. Several: count by class and a list to narrow down | – |
| Elements | Every element by class, with a filter. A class heading selects the whole class | Click, Shift adds; hover tints it in 3D |

### Rules

1. **One meaning, one colour.** Swiss red (`--hi`) only for: where you are (current project, active tab of the focused window), the selection, failing values, the loading line. Green only for a passing check's dot. Everything else is ink, muted ink and lines on warm paper.
2. **The selection is GlobalIds**, shared by every view. Escape clears it (not while typing or in a menu).
3. **Numbers**: tabular figures, right-aligned, no thousands separator (mm read better as 1650), units in the column header.
4. Text from the build (labels, notes, assumptions) is shown as the Python wrote it; the app does not rephrase engineering.
5. Icon-only controls have a tooltip; disabled buttons say why in their title.
6. With reduced motion, the loading line stands still and pop-ups appear at once.

## 3. Look

Taken from the Locus portfolio (`locus-mono/app/app.css`): the same tokens (`--bg` #f3efe6, `--fg` #1a1918, `--muted`, `--line`, `--tile`, `--hi` #d0202e; dark: #151413, #ece6da, `--hi` #ff4a55), one family (Archivo variable, self-hosted through `@fontsource-variable`), the theme from the system unless chosen (`workbench.theme`, set before the first paint). Added for a tool: `--panel` (windows a step lighter than the frame), `--ok`, `--hi-tint`, a denser type scale (14 px UI, 13 px tables). Dockview's theme variables are mapped onto these tokens (`.wb-dock`). The drawings' own colours give way to the theme through classes (`mat-board`, `wall`, `sel`, …).

The layout ideas (rail, header, toolbar in a fixed order, window frame, status bar, Dev Panel) follow Schotter's app; nothing is copied from it (Schotter is employer work). The icons are drawn after Lucide (ISC).

## 4. API and the project interface

The back end only answers on 127.0.0.1:4200; the front end proxies `/api`.

| Method and path | Answer |
| --- | --- |
| `GET /api/health` | `{ok, service}` |
| `GET /api/projects` | `{projects: [{id, title, subtitle, status, parametric, models: [{file, bytes}]}]}` from the READMEs and `models/*.ifc` |
| `GET /api/projects/:id` | The project's `WORKBENCH` (title, summary, params). 422 for a model-only project |
| `POST /api/projects/:id/build` `{values}` | The build (below) plus `build` (cache key) and `modelUrl`. 422 with `{error}` when the Python refuses the input; 500 with the traceback's last lines when it fails |
| `GET /api/projects/:id/models/:file` | A project's own IFC |
| `GET /api/builds/:id/:build/:file` | The IFC of a build made from the app |

Ids, file names and build keys are checked against patterns; values against `{key: number | short string}` (zod). The cache keeps the last 40 builds per project.

**Build result** (from `workbench()` in `build.py`, plus the model check added by `lab.workbench`):

```
elements  [{guid, key, name, ifc_class, tag, material, product, shapes: [{min, size}]}]   mm, project coordinates
tables    [{id, title, columns, rows: [{cells, ids, ok, link}], units?}]
checks    same shape as tables; ok per row
drawings  [{id, title, svg}]            shapes carry data-id = GlobalId
summary   [{label, value, ok?}]
notes     [str]                         assumptions to confirm
model     "niche-shelving.ifc"          in the build folder
check     {schema, issues, triangulated, failed, ok, messages}   lab.ifc validate + triangulate
```

CLI behind it: `uv run python -m lab.workbench list | describe <project> | build <project> --values '<json>' --out <dir>`; exit 2 with `{"error"}` for refused input.

## 5. Status

Working (verified 2026-12-18 in Chrome, light and dark, with Playwright): project list; niche shelving builds, rebuilds on input changes (depth 300 makes the bracket check fail and the header turns red), all views linked both ways (table row → 3D, elevation and Properties; 3D pick → Properties and the marked check rows); Casa ATO (512 elements), FZK-Haus (82) and the sample apartment (83) open as models with properties from their property sets; `?select=` in the address; layout kept and reset; Dev Panel; production builds of both parts; no console errors.

Not built yet: see section 7.

## 6. Change log

| Date | Change |
| --- | --- |
| 2026-12-18 | First version: back end, front end, `lab.workbench` (CLI, tables, orthographic SVG), the niche shelving's `build.py` refactored into a `Design` object with the workbench interface (shop files unchanged byte for byte, element GlobalIds unchanged) |

## 7. Open items

1. **Editing in the views** (agreed for later): move and stretch in 3D or in a drawing, written back as input values, with undo. Depends on the sample apartment's round-trip test.
2. **Rendering**: a nicer still of the 3D view (three.js path tracing, or Blender over MCP with the security rules in decision C).
3. **Drawings for architecture**: plans and sections cut from any IFC (IfcOpenShell's drawing tools or a section in three.js), not only the boxes a furniture build records.
4. **ids-review link**: ids-review's issues carry GlobalIds; `#/<project>?select=…` already selects them, but its models (Medical-Dental Clinic) live in that repo (`~/GitHub/ids-review/models/`). ids-review prefers a path option (an allow-listed outside folder the back end may serve) to a symlink into this repo, which could be committed by accident (2026-12-18). On its side: `record_issue` gets an `elements` field and the report links each issue to the viewer.
5. **Save design variants**: name a set of inputs, compare two builds side by side. Today the inputs are kept per browser only.
6. **More parametric projects**: the base and bench lids of the niche, then Casa ATO once its GlobalIds are stable.
7. **Web-only later?** Not needed to go online: the same Python can run in the back end's container (Coolify, the `coolify-app` pipeline). Running the Python in the browser (Pyodide with IfcOpenShell's WebAssembly build) is possible later if a no-server version is wanted; the front end would not change because it only sees the JSON.
8. Split the bundle (web-ifc on demand); test Safari and Firefox.

## 8. Lessons learned

1. `three`'s `Box3.setFromObject` reads world matrices: with `matrixAutoUpdate = false` meshes, call `updateMatrixWorld(true)` before fitting, or the camera frames the origin.
2. web-ifc returns y-up geometry: IFC +y (out of the wall, into the room) is three's −z. "Front" looks from −z.
3. Express's `sendFile` refuses paths through dot-folders (`.cache`) unless `dotfiles: "allow"`.
4. dockview's React bindings are a separate package (`dockview-react`); the `dockview` package is the core only. Keying the whole dock by project avoids disposed-API errors on a switch.
5. A build cache keyed on inputs alone serves stale drawings after a code change: the key includes the newest modification time of `build.py` and `src/lab/`.
6. A CSS class shared by two components (`.num` for the input box and numeric table cells) boxed every number in the tables; name component classes by component.

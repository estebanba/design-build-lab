# workbench: visual and interaction design critique

Date: 2026-12-21. Report only: no files in any repo were changed.
Lenses: `emil-design-eng` (all of it: animation framework, component principles, performance, accessibility, review checklist, Before/After table format) and `frontend-design` (committed aesthetic or generic default; type scale; structure as information; restraint).
App: `apps/workbench/workbench-front`, running at http://localhost:5430, read alongside `SPEC.md` (sections 2, 2a to 2c, 3) and `README.md`.

Shots are in `<scratch>/audit2/design/shots/`. Below they're named by file only (`shots/…`). Scripts: `shoot.mjs` and `shoot2.mjs` in the same folder. Every context started with empty storage, so what you see is the default layout. No page errors came up in any run.

Short paths: `css` = `workbench-front/src/styles.css`; components are under `workbench-front/src/`.

---

## 0. Diagnosis in one paragraph

The developer's complaint ("a patch of tiles without any hierarchy and modularity") is accurate, and the cause is structural, not decorative. At 1440 × 900 the screen is **five vertical strips of roughly equal visual weight**: the rail (232 px), the left panel (320), the 3D tile (286), the drawing tile (263) and Properties (340). They sit on **one paper colour**, divided by **one hairline**, and topped by **five horizontal bands** (header, toolbar, three 32 px panel or tab heads). The model, which is the product, gets 38 % of the width. The build's verdict (checks, droop, cost) is the smallest type on the screen after the status bar. The primary control (Inputs) is the third of four stacked sections and shows about 120 px of fields. Nothing is bigger, darker, raised or set apart, so the eye has no entry point. Every region looks like every other region, and the tools in the toolbar act on four different regions from one undivided line. The tokens (paper, Archivo, Swiss red, the one-meaning-one-colour rules) are a committed and good system. The **composition** above them is the generic dockview-plus-two-sidebars default. The fix is a region structure with a clear figure (the workspace), a clear verdict (a title block), and side panels split by job: left for what you change, right for what you inspect. Section 2 gives it.

---

## 1. Measured facts behind the critique

From `shoot.mjs` at 1440 × 900, light, default layout (`shots/01-light-1440-default.png`):

| Region | x, y, w, h (px) | Share of width |
| --- | --- | --- |
| Rail | 0, 0, 232, 900 | 16 % |
| Header | 232, 0, 1208, 77 | – |
| Toolbar | 232, 77, 1208, 40 | – |
| Left panel | 232, 117, 320, 756 | 22 % |
| **Workspace (3D + drawings)** | 552, 117, **548**, 756 | **38 %** |
| of which the 3D tile | ≈ 286 wide | 20 % |
| Right panel (Properties, empty) | 1100, 117, 340, 756 | 24 % |
| Status bar | 232, 874, 1208, 26 | – |

There are 149 px of chrome (header, toolbar, panel heads) above the first pixel of content, crossed by five horizontal rules.

Type in use (text nodes): 10 px ×5, 11 px ×43, 12 px ×153, **13 px ×702**, 14 px ×20, 15 px ×1, 18 px ×1, 22 px ×1, plus SVG sizes. Weights: 400, 560, 600, 650, 700, 760 (and 800 in the modal). That is six sizes between 10 and 15 px, one pixel apart, and three weights (560, 600, 650) that read as the same weight.

Token contrast (WCAG ratio):

| Pair | Light | Dark | Meaning |
| --- | --- | --- | --- |
| `--bg` vs `--panel` (frame vs windows) | **1.05** | **1.06** | Invisible: "windows a step lighter" (css:11, SPEC §3) isn't perceptible |
| `--line` vs `--bg` (the only separator) | 1.31 | 1.34 | Hairline, fine as a rule but it's doing all the structural work |
| `--muted` vs `--bg` | 5.59 | 5.59 | Good |
| `--muted` vs `--tile` | 4.97 | 4.94 | Good |
| `--hi` vs `--bg` | 4.66 | 5.57 | Good |

The dock holds **17 views; one group holds 16 of them** (drawings, tables, Checks, Compare, PDF), so its tab bar overflows to "∨ 15" (`shots/13-light-tab-overflow.png`).

Hit areas under 24 px: every variant and version checkbox (13 × 13), the sub-project checkboxes (13 × 13 inside a 22 × 22 label), "Compare all 3" and "Compare all 5" (67 × 16), "More…" (38 × 17), the variant names (19 px tall), and the shop links in tables (14 px tall).

---

## 2. Layout hierarchy: what's wrong and the proposed region structure

### 2.1 What the current structure says

```
┌───────┬──────────────────────────────────────────────────────────────────────┐
│ rail  │ HEADER   Kitchen niche (22/760)             checks · drop · lid · cost │ 77
│ 232   ├──────────────────────────────────────────────────────────────────────┤
│       │ TOOLBAR  Inputs | Views Reset | Fit Rebuild IFC | ● Bonsai ×3 | Props │ 40
│       ├───────────────┬──────────────┬──────────────┬────────────────────────┤
│       │ Inputs and el.│ 3D           │ Elevation ∨15│ Properties             │ 32 (three heads)
│       │ SUB-PROJECTS  │              │              │                        │
│       │ VARIANTS      │   model      │   drawing    │  "Select an element…"  │
│       │ INPUTS        │   (small)    │   (small)    │                        │
│       │ ELEMENTS      │              │              │                        │
│       │ 320           │ 286          │ 263          │ 340                    │
│       ├───────────────┴──────────────┴──────────────┴────────────────────────┤
│       │ status                                                               │ 26
└───────┴──────────────────────────────────────────────────────────────────────┘
```

Problems, in order of weight:

1. **No figure.** Nothing says "this is the work". Panels, tiles and frame share one surface (contrast 1.05) and one hairline, so the dock reads as a fifth column, not as the canvas.
2. **Proportions are inverted.** Chrome and inspection (rail, left panel, right panel) take 62 % of the width. The model and drawings take 38 %. In Revit, Bonsai or Rhino the viewport is 65 to 75 %.
3. **Scopes are mixed.** One toolbar spans everything but acts on four things: the panels (Inputs, Properties), the workspace (Views, Reset layout), the 3D tile (Fit 3D) and the model or project (Rebuild, IFC, Bonsai ×3). Its position above the side panels implies it governs them too.
4. **Jobs are mixed.** The left panel stacks designing (Variants, Inputs) with inspecting (Sub-project visibility, the element browser). The right panel is inspection only, and empty most of the time.
5. **Cause and effect are far apart.** You change an input at bottom left (x ≈ 400, y ≈ 700). Its effect on the verdict shows at top right (x ≈ 1000 to 1400, y ≈ 50) in 14 px type.
6. **Heading levels are duplicated.** The project name appears in the rail and the header. Panel titles ("Inputs and elements") sit above section titles ("INPUTS") above group titles ("Niche"), and the sub-project and group are both "Shelves" one pixel apart (`shots/11-light-inputs-open.png`). Three toggles exist for each side panel: the toolbar switch, the × in its head, and the strip.

### 2.2 Proposed region structure

One idea organises it: **left is what you change, centre is the work, right is what you inspect, and the top holds the project and its verdict.** Each toolbar control moves next to the region it acts on.

```
┌──┬───────────────────────────────────────────────────────────────────────────────┐
│  │ Kitchen niche ▾   shelves, bench and corner…     ┌ TITLE BLOCK ───────────────────┐ │
│R │ (22/760 wide)                                   │Checks  Front drop  Lid   Cost  Sheets│ 64
│A │                                                 │● pass  1.41/1.5mm  0.39  ≈1384€  4   │ │
│I │                                                 └────────────────────────────────┘ │
│L ├──────────────┬────────────────────────────────────────────────┬───────────────┤
│  │ DESIGN       │ Views ▾  Layout ▾                Model ▾ (IFC, Bonsai) │ INSPECT       │ 36 workspace bar
│52│ Variant:     ├────────────────────────────────┬───────────────┤ Elements      │
│  │ Corner 2 v1 ▾│                                │ Elevation     │  filter       │
│  │ [Save] [Cmp] │        3D                      │ Section A–A   │  tree         │
│  │──────────────│        (the figure:            │ Cutting plan  │───────────────│
│  │ Shelves      │         ≥ 55 % of width,       │ (drawings     │ Properties    │
│  │  Niche       │         raised panel on a      │  group)       │  (when one is │
│  │  Shelves     │         darker ground)         │               │   selected;   │
│  │ Bench…       │                                │               │   else the    │
│  │ (inputs fill │────────────────────────────────┴───────────────│   build's     │
│  │  the column) │ Cut list · Shopping · Positions · Checks (strip)│   notes)      │
│  │ 300          │                       ≈ 820 to 900             │ 280           │
│  ├──────────────┴────────────────────────────────────────────────┴───────────────┤
│  │ build 151b2efb · IFC4 0 issues · 76 triangulated            Bracket S2.3 (hover) │ 24
└──┴───────────────────────────────────────────────────────────────────────────────┘
```

Rules for the structure:

1. **Rail collapsed by default inside a project** (52 px with initials, as at < 1280 px today). The full rail is a project chooser, not a permanent column. Better still, turn the project name into a menu button ("Kitchen niche ▾") and drop the duplicate name. Saves 180 px.
2. **Left panel = Design** (parametric only): a compact variant bar on top (current variant and version as a menu, Save, Compare), then Inputs filling the rest of the column. Sub-project visibility moves to the 3D tile (a "Show ▾" menu in its tool pill) or to the Inspect panel. A model-only project has **no left panel at all**.
3. **Right panel = Inspect**: the Elements tree on top, Properties below, split by a draggable divider. With nothing selected, Properties shows something useful (the build's notes, "Assumptions to confirm") instead of a sentence of instructions. It's the same panel for parametric and model projects, so the mental model doesn't change between projects.
4. **Workspace bar** directly above the dock and only as wide as the dock: Views, Layout (Reset, and saved arrangements later), and at its right end a **Model ▾** menu (Download IFC, Open in Bonsai, To Bonsai, From Bonsai, with the Bonsai status dot on the menu button). Side-panel switches go at the two outer ends of this bar, each on the side of its panel (the SPEC's own rule, made literal). Fit 3D and Rebuild leave the bar: Fit is in the 3D tile already, and Rebuild belongs to the build id in the status bar (click to rebuild) or to the Design panel.
5. **Title block** for the verdict (see A5): the project's characteristic object, drawn like a drawing sheet's title block. Ruled cells, 11 px labels, 18 to 20 px tabular values, failing cells tinted. This is where the brief's boldness should go.
6. **Default dock = three groups with distinct jobs**: 3D (left, about 60 % of the dock), Drawings (right, about 40 %), and Tables and Checks as a bottom strip across both (about 30 % of the height). Compare is not a tab: it's a mode (A9).
7. **Figure and ground**: the dock area gets a darker ground (`--tile`) with a 4 to 6 px gutter. Each dock group is a raised `--panel` sheet with a 4 px radius. Side panels and bars stay flat on `--bg`. That's one step of elevation, used once, and it makes the tiles read as tiles on a table rather than cells in a spreadsheet.

The resulting widths at 1440: 52 + 300 + **808** + 280 = 1440, so the workspace goes from 548 to 808 px (+47 %). With Inspect collapsed while nothing is selected (optional, remembered) it's 1058 px.

At 1100: 52 + 280 + 768, with Inspect as a 30 px strip that opens over the dock instead of pushing it. The workspace bar holds four controls, so it never wraps (today the toolbar wraps, `shots/01-light-1100-default.png`).

### 2.3 Type scale and density (to make the hierarchy legible)

Four sizes and three weights, named, replacing the six-size, six-weight spread:

| Token | Size / line | Weight | Used for |
| --- | --- | --- | --- |
| `--fs-display` | 22 / 1.2, `font-stretch: 125%` | 760 | Project name, modal title (as now) |
| `--fs-title` | 15 / 1.3, `font-stretch: 112%` | 700 | Panel and region titles, Properties' element name, sub-project heads, Compare column names, title-block values (at 18 to 20) |
| `--fs-body` | 13 / 1.4 | 400 (600 for emphasis) | Everything else: fields, lists, tables, buttons |
| `--fs-label` | 11.5 / 1.3 | 400 muted, or 600 caps for the one caps level | Labels, units, notes, counts |

Drop 10, 12, 14 px and the weights 560 and 650. Density: rows at 26 to 28 px (lists, variants, fields) on a 4 px grid. Panel padding 12 px. Section gaps 16 px. Group gaps 8 px. Today it's 2, 3, 4, 5, 6, 7, 8 and 10 px all in use (css:216 to 236, 299 to 318, 466 to 483).

---

## 3. Findings, ranked by impact

Each finding gives what you see (and the shot), why it matters (per the skills), where it lives (file:line), and a concrete fix. Group A covers structure and hierarchy, which is what the complaint is about. Group B covers components and states. Group C covers motion and interaction (emil-design-eng). Group D covers the secondary screens.

### A. Structure and hierarchy

**A1. The model gets 38 % of the width; the screen is five equal columns.**
- See: `shots/01-light-1440-default.png`, `shots/01-dark-1440-default.png`. The 3D tile is 286 px wide and the drawing 263. Properties is 340 px holding one sentence. In `shots/10-light-model-project.png` a 512-element building model gets the same 548 px.
- Why: frontend-design, "visual structure is information". Equal columns say "these are equally important", which is false. Emil, "good defaults matter more than options": the default layout is what the user lives in, and today it needs four manual adjustments to become usable.
- Where: `App.tsx:41-81` (both side panels always mounted open), `components/SidePanel.tsx:12` (`defaultWidth = 320`), `App.tsx:75` (`defaultWidth={340}`), `components/Rail.tsx:20` (rail open unless narrow), `css:19` (`--rail: 232px`).
- Fix: the structure in section 2.2. Concretely: rail collapsed by default in a project, left 300, right 280, and the right panel collapsed while the selection is empty (or narrower, 240, until something is selected). Model-only projects drop the left panel.

**A2. There's no figure and ground: frame, panels and tiles are one surface.**
- See: every default shot. The panels' `--panel` (#f8f5ee) against the frame's `--bg` (#f3efe6) has a contrast of 1.05, and 1.06 in dark (#1b1a18 vs #151413). The only structure is a 1.31:1 hairline. The dock's tab bars use `--bg`, the same as the side heads, so the three 32 px bars at y = 117 read as one continuous ruled band.
- Why: frontend-design, "visual structure is information" and "spend your boldness in one place". Here structure is spent evenly everywhere (hairlines on every edge), so it carries no information. This is also the "patch" the user sees: cells of equal value.
- Where: `css:5-11` (tokens), `css:24`, `css:30` (dark), `css:143-146` (side backgrounds), `css:172-209` (dock theme mapping, especially `--dv-tabs-and-actions-container-background-color: var(--bg)` at 174 and `--dv-separator-border` at 186).
- Fix: one elevation step, used once. Light: frame and bars `--bg #f1ece1`, dock ground `--ground #e4ddcf` (the current `--tile`), windows `--panel #fbf9f4`. Dark: frame `#161514`, ground `#0f0e0d`, windows `#1f1d1b`. Put the dock in a padded host (`.dock-host { inset: 6px }` on a `--ground` background) and set dockview's group gap (`gap` option, or a 6 px transparent sash) so the groups separate, with a 4 px radius on `.dv-groupview`. Side panels lose their `--panel` fill and sit on `--bg`, so they read as furniture and the dock reads as the table.

**A3. Three bands of chrome, and three controls for each side panel.**
- See: `shots/01-light-1440-default.png`. Header (77) + toolbar (40) + panel heads (32) = 149 px before content. The left panel is toggled by "Inputs" in the toolbar, the × in "Inputs and elements", and the strip when closed. The label differs each time: "Inputs", "Inputs and elements", "Inputs and elements" (vertical). The right panel the same way. The strip's icon (sliders, info) differs from the toolbar's icon (side-left, side-right) (`shots/06-light-sides-collapsed.png`).
- Why: frontend-design on writing: "an action keeps the same name through the whole flow". Emil: "unseen details compound". Three names and two icons for one thing is the kind of inconsistency that makes a tool feel assembled.
- Where: `components/Toolbar.tsx:79-83` and `141-143`, `components/SidePanel.tsx:31-39` (strip), `68-73` (head with ×), `App.tsx:44-47`.
- Fix: remove the side panels' head rows (save 32 px; the sections have their own heads). Keep one switch per panel at the outer ends of the workspace bar, using the same icon and word as the strip ("Design", "Inspect"). The strip stays as the collapsed state. Header and toolbar shrink to one 64 px project bar plus a 36 px workspace bar that spans only the dock.

**A4. The toolbar is one undivided line acting on four different scopes, with no primary action.**
- See: `shots/02-light-hover-toolbar.png`. There are 11 controls at the same 13 px weight with equal separators. "Fit 3D" duplicates the 3D tile's "Fit". "Rebuild" is rarely needed (inputs rebuild after 300 ms). "To Bonsai" sits disabled most of the time. The Bonsai group (dot plus three buttons) takes the toolbar's prime middle. At 1100 px it wraps, leaving "Properties" alone on a second row (`shots/01-light-1100-default.png`; SPEC §7 item 9).
- Why: frontend-design, restraint ("remove one accessory"). Visual structure as information: a control's position should tell you what it acts on.
- Where: `components/Toolbar.tsx:78-145`, `components/BonsaiGroup.tsx:33-55`, `css:102-115`.
- Fix: as in section 2.2, rule 4. The workspace bar holds `Views ▾`, `Layout ▾` and, at the right, `Model ▾` (Download IFC; Open in Bonsai; To Bonsai; From Bonsai, each disabled with its reason in the menu, which has room for the reason text that a `title` hides). The Bonsai dot rides on the Model button. Fit 3D goes (the tile has it), and Rebuild moves to the status bar's build id. The selection chip moves into the Inspect panel head ("1 selected ×").

**A5. The build's verdict is typeset as footnotes.**
- See: `shots/01-light-1440-default.png`, top right. Labels are 11 px muted and values 14 px regular, pushed to the far right, as far as possible from the inputs that drive them. A failing value is only red text plus a 7 px dot (SPEC §2 item 2). In Compare the same values are bigger (13 px in columns) than in the header's own labels.
- Why: frontend-design. The hero is "the most characteristic thing in the subject's world", and "type is an active part of the design". In a design-and-check tool, the characteristic object is the verdict: does it pass, how much does it cost, how many sheets. Architecture already has a form for this, the **title block** of a drawing sheet. Using it is subject-grounded and not a template.
- Where: `components/Header.tsx:14-28`, `css:95-99`, `css:356-359` (help target), `css:89-91`.
- Fix: a title block, a ruled grid of cells (1 px `--fg` outer rule, `--line` inner rules) with label 11.5 px muted top-left and value 18 to 20 px tabular below. A failing cell gets a `--hi-tint` fill and a 2 px `--hi` top rule, not just red text. The "?" mark becomes the whole cell's hover state (cursor help, tint) rather than a 14 px circle next to every label. Place it in the project bar, right-aligned, top-aligned with the name. Five cells at about 120 px each is 600 px, which fits at 1100 too. Keep the tooltip and modal behaviour.

**A6. The left panel buries the primary control and mixes two jobs.**
- See: `shots/01-light-1440-default.png`. Sub-projects (115 px), Variants (330 px), Inputs (third: a two-line lead paragraph, a status line, a disabled reset, and then about one field), Elements (a list of 76). `shots/11-light-inputs-open.png`: even with two sections collapsed, Inputs shows two fields because Elements takes the lower half.
- Why: hierarchy by position. The first and largest region should be the main task. Designing (Variants, Inputs) and inspecting (visibility, element tree) are different modes of attention.
- Where: `App.tsx:49-70` (section order), `components/SidePanel.tsx:97-111` (open sections share height equally: `css:159` `flex: 1 1 0`), `panels/InputsPanel.tsx:84-90` (the lead paragraph repeats the project summary in the panel).
- Fix: Design panel = variant bar + Inputs only. Elements moves to Inspect (right). Sub-project visibility moves to the 3D tile ("Show ▾" in its tool pill, which also filters the drawings, as now) or to the top of the Elements tree, as eye toggles on the three sub-project rows. That's where Revit and Bonsai users look for visibility. The lead paragraph moves behind the header subtitle's "More…".

**A7. One dock group holds 16 views; the Views menu is a flat list of 17 with every item ticked.**
- See: `shots/13-light-tab-overflow.png`, `shots/12-light-views-menu.png`. Drawings, tables, Checks, Compare and a PDF are all tabs in the 263 px group. Only one or two tab names fit, and the rest hide behind "∨ 15". The Views menu ticks everything because everything is open, so the ticks carry no information.
- Why: structure as information again: three kinds of content (drawings, tabular data, assessment) in one undifferentiated strip. Emil: "good defaults". The default arrangement is the first impression of "modularity", and it's one module with 16 drawers.
- Where: `components/Workspace.tsx:58-69` (`defaultLayout`: everything after 3D goes "within" the first right tile), `components/Workspace.tsx:33-51` (flat `viewsFor`), `components/Toolbar.tsx:90-103`.
- Fix: the default opens three groups (3D; Drawings with Elevation, Section A–A and the cutting plans; a bottom strip with the tables and Checks). Images and Compare aren't opened by default. Views gets section headings (Model, Drawings, Tables, Checks, Pictures) and ticks only what's open. Add sub-project prefixes as a lighter second line rather than "Shelves: cut list" text, or group tables by sub-project under the Tables heading.

**A8. Tables and Checks are unreadable at their default size.**
- See: `shots/15-light-table.png`. The cut list in the 263 px tile shows three and a half columns ("Length (g…"). In `shots/14-light-checks.png` the value columns are cut off, so the numbers that matter (sag, stress, limit) are off screen.
- Why: density must suit the content. Tabular data wants width, not height.
- Where: a consequence of A1 and A7. Also `css:276-278` (`td` `min-width: 6ch`, first column `14ch`).
- Fix: the bottom strip in A7 gives tables the full dock width. Inside Checks, put the pass or fail column first (dot plus value), so a narrow tile still shows the verdict per row.

**A9. Compare is a cramped tab, not a mode; its rows don't line up.**
- See: `shots/08-light-compare5.png`. Compare opens in the 263 px group: the bar's text wraps to five lines and the columns show one and a half variants. Maximized (`shots/08-light-compare5-maximized.png`) it's still 548 px, because the side panels stay. The fifth column is off screen behind a horizontal scroll, and each 3D view is about 150 × 110 px, so the objects being compared are the smallest thing on the screen. The summary rows don't align across columns: "Checks" sits at y = 435 in column 1 and y = 453 in columns 2 and 3, because the column headers wrap to different heights. The header's title block still shows only the current build, which competes with the comparison.
- Why: frontend-design. Lead with the characteristic thing (here, five forms side by side). Structure as information: values meant to be compared must share a baseline. Emil, "motion that answers a person's action… shows what changed": pressing Compare should visibly change the mode, and today it silently adds a tab somewhere.
- Where: `panels/VariantsPanel.tsx:43-46` and `panels/InputsPanel.tsx:135-140` (`showView(dock, COMPARE_VIEW)`), `panels/ComparePanel.tsx:232-312`, `css:486-503` (`.compare-view { aspect-ratio: 4/3; max-height: 46vh }`, `minmax(170px, 1fr)` at `ComparePanel.tsx:243`).
- Fix: Compare becomes a workspace mode. It takes the whole dock area, collapses both side panels to strips while it's open, and puts a clear "Back to the design" in the workspace bar. Columns use `minmax(220px, 1fr)` with the 3D view filling the free height (`flex: 1`, no aspect-ratio cap). The header for each column is one line (name, ellipsis, full name in a title), with the version note in the column foot. The summary becomes one table under the views, with rows as metrics and columns as variants, so values share baselines and the "diff" bolding reads across. Use `display: grid` with `grid-template-rows: subgrid` if you keep per-column markup. In compare mode the title block shows "Comparing 5" instead of the current build's values.

**A10. The type scale has six sizes one pixel apart, and weight carries the hierarchy alone.**
- See: section 1 metrics. The panel title "Inputs and elements" (13/600), table headers (12/600), input group legends (13/600), the Properties element name "Bracket S2.3" (13/650, `shots/03-light-selected.png`) and KV group heads (12/650) are all the same visual level. The selected element's name, the answer to "what am I looking at?", is no bigger than a table header. Sub-project "Shelves" (14/700 at 112 %) sits directly above group "Shelves" (13/600) (`shots/11-light-inputs-open.png`).
- Why: frontend-design, "set a clear type scale following The Elements of Typographic Style". Steps need to be perceptible (a ratio of about 1.15 to 1.25), and 13 → 14 → 15 isn't.
- Where: `css:39, 65, 67, 90-91, 97-98, 151, 163, 166, 223, 225, 227, 234, 273-275, 292, 302, 314, 316, 345, 381, 413, 426, 445, 478, 480, 492, 495`.
- Fix: the four tokens in section 2.3. Properties `h2` → `--fs-title`. Sub-project head → `--fs-title`, group legend → `--fs-body`/600. Panel titles go away (A3). KV heads → `--fs-label` 600.

**A11. Selection is either a flood of red or invisible.**
- See: `shots/16-light-input-changed.png`. Selecting the niche back wall paints a full-saturation `--hi` slab over a third of the 3D view, which makes it the heaviest mass on the screen and swallows the shelves in front. `shots/03-light-selected.png`: selecting a bracket gives a 3 px red tick in the drawing and nothing you can find in 3D.
- Why: SPEC §2 rule 1 ("red in very small amounts"). A large element breaks it, and the "one accent" turns into the page's main colour. Emil, "unseen details compound": selection is the most frequent feedback in the app.
- Where: `panels/ViewerPanel.tsx:28` (`selMat` Lambert), `151-163` (`selMat.color.copy(hi)`), `css:266-267` (drawing `.sel rect { fill: var(--hi) }`).
- Fix: in 3D, fill selected meshes with a mix (`hi.lerp(base, 0.55)`, so about 45 % red) **and** draw their edges in `--hi` at 2 px (an `EdgesGeometry` overlay with `depthTest: false` at low opacity behind, so hidden edges show faintly). Small parts become findable and large ones stay legible. In drawings, use `fill: color-mix(var(--hi) 35%, var(--wood))` with `stroke: var(--hi); stroke-width: 2` (non-scaling). Optional: dim unselected elements to 60 % opacity while something is selected (as Bonsai's isolate does), so the selection reads by contrast rather than by saturation.

**A12. The 3D fit leaves the model small in its tile.**
- See: `shots/05-light-maximized.png`. In a maximized 3D tile the niche fills about 25 % of the area. In `shots/01-light-1440-default.png` it uses about 60 % of a 286 px width.
- Why: the figure should fill its frame. A bounding sphere is very loose for a flat, wide object like a wall unit.
- Where: `viewer/fit.ts:28-32` (sphere of the box diagonal, × 1.02).
- Fix: fit the eight box corners projected into camera space. Compute the distance so the extremes hit 92 % of the narrower half-angle (the usual "fit to projected box"). Keep the refit-until-touched behaviour.

**A13. The right panel spends 340 px on an empty state.**
- See: `shots/01-light-1440-default.png`, `shots/08-light-compare5.png`, `shots/10-light-model-project.png`. "Select an element in the 3D view, a drawing, a table or the element list." at 13 px in 24 % of the screen.
- Why: frontend-design, "treat emptiness as a moment for direction". An empty state should either earn its space or give it back.
- Where: `panels/PropertiesPanel.tsx:52`, `App.tsx:74-80`.
- Fix: with the Inspect panel from section 2.2, the Elements tree fills it when nothing is selected. Or, if Properties stays alone, it auto-collapses to its strip while the selection is empty and opens on the first selection, remembered per session, with no animation (frequent action).

**A14. The rail is the quietest region yet takes 16 % of the width; the app's name is muted.**
- See: `shots/02-light-hover-rail.png`. "workbench" in 18 px regular muted, four projects and two tools. The current project's name is repeated in the header at 22/760.
- Why: hierarchy by size and position. A permanent column for a choice made once per session.
- Where: `components/Rail.tsx:16-117`, `css:61-79`.
- Fix: rail collapsed by default in a project. Or remove the rail from the project screen: make "Kitchen niche ▾" in the project bar a menu listing projects (with their status line) and tools, and show the full rail only on a home view (`#/`), where it can be a proper index with status, last build and model counts. Either way the 18 px muted wordmark should go: in the collapsed rail a mark (the favicon's black square with a red bar, `index.html:8`) is identity enough.

**A15. Status and selection are reported three times.**
- See: `shots/03-light-selected.png`. "1 selected" in the toolbar chip, "1 selected" at the status bar's right, and the Properties name. The hovered element shows in the status bar (good) and is tinted in 3D (good).
- Why: restraint ("remove one accessory").
- Where: `components/StatusBar.tsx:31-33`, `components/Toolbar.tsx:133-140`.
- Fix: keep the count with its × in the Inspect head. Drop it from the status bar. The status bar keeps build, check and hover.

### B. Components and states

**B1. After closing the help modal, its tooltip reopens and covers the dock's tab bar.**
- See: `shots/04-light-after-modal-close.png`. After Escape, focus returns to the summary value (correct), `onFocus` shows the tooltip again, and it covers the drawing tile's tab bar and maximize button. Playwright's click on the maximize button was intercepted by it for 30 s, so a real click is blocked too until the pointer passes over it.
- Why: emil, "handle edge cases invisibly". WCAG 1.4.13 is respected (Escape dismisses it), but the user didn't ask for it.
- Where: `components/HelpTip.tsx:15-19` (`show` on any focus), `25` (`onFocus={show}`), `42` (focus returned by `requestAnimationFrame(() => target.current?.focus())`).
- Fix: set a `returning` ref before returning focus and skip `show()` once. Or show on focus only when `target.matches(':focus-visible')`.

**B2. Variant and version rows: tiny targets, destructive × next to expand, underline noise.**
- See: `shots/07-light-variants-panel-crop.png`. 13 × 13 checkboxes. Names are 19 px link-buttons. Every version line is underlined, so the column reads as a block of underlines. The delete × (26 px) sits 20 px from the "v1 ⌄" expand control, and both are muted 12 px. "Current inputs" and "Decided design" are muted pseudo-rows mixed with real variants.
- Why: emil, hit areas and "buttons must feel responsive". Fitts: destructive actions shouldn't neighbour frequent ones. Frontend-design: "visual structure is information", and the underline should mean "link", not "row".
- Where: `panels/VariantsPanel.tsx:88-128`, `css:473-484`.
- Fix: each row is a 28 px full-width `label` (checkbox + name), with hover tint and press feedback. Load moves to a "Load" text button shown on row hover and focus. Delete goes into a row "⋯" menu (or appears only on hover, at the far right, after a 12 px gap). Versions without underline: version number in tabular 600, note in body, time in label muted, right-aligned. Separate "Current inputs" and "Decided design" from saved variants with a 1 px rule and an 11.5 px label ("Compare also"). The Compare button becomes the panel's one primary button (filled `--fg` on `--bg`) when one or more is ticked.

**B3. Inputs: two levels share one name, the lead text occupies prime space, and notes float away from fields.**
- See: `shots/11-light-inputs-open.png`. "Shelves" (sub-project) over "Shelves" (group). The project lead paragraph (two lines and More…) plus "The decided design · Reset to decided values" take 110 px before the first field. Field notes ("checked on site") sit under the label in 11 px with no indent, so they read as stray text.
- Why: frontend-design, "let each written element do exactly one job". Hierarchy (A10).
- Where: `panels/InputsPanel.tsx:84-103` (lead and bar), `106-108` (part head), `133-147` (notes), `css:216-236, 345-346`.
- Fix: drop the lead (A6). Put the status "3 changed · Reset" in the variant bar (it's the same state: changed since the variant or the decided values). Sub-project head at `--fs-title` with a 1 px rule above. Group as a 600 body legend. Notes in the label column at `--fs-label`, indented under the label, with the "decided: 2305" link on the field side (right-aligned under the input), where the value it resets lives.

**B4. Disabled controls are permanent clutter.**
- See: `shots/01-light-1440-default.png`. "To Bonsai" (disabled until something is selected), "Reset to decided values" (disabled at the decided design), "Compare" (disabled with nothing ticked). All are at 55 % opacity muted, about 3:1, legible enough to read and too faint to look actionable.
- Why: restraint. A disabled control that is disabled most of the time is noise. Emil: good defaults.
- Where: `css:113`, `panels/InputsPanel.tsx:98-101`, `panels/VariantsPanel.tsx:131-133`, `components/BonsaiGroup.tsx:45`.
- Fix: hide "Reset" until something changed (it is state-dependent and reversible anyway), and put "To Bonsai" in the Model menu (A4), where a disabled item with a reason is normal. Hide Compare until there's a tick ("Compare 2" appears).

**B5. Viewer instructions are permanent text in the work area.**
- See: `shots/01-light-1440-default.png`. "Drag to orbit, right-drag or arrow keys to pan, wheel to zoom. Click selects, Shift adds." wraps to two lines at the bottom of the 3D tile, in every tile, forever.
- Why: restraint. Instructions belong where you look when you need them.
- Where: `panels/ViewerPanel.tsx:267`, `css:251`.
- Fix: a "?" or keyboard icon in the 3D tool pill whose tooltip holds the gestures. Or show the hint only until the first orbit, remembered.

**B6. Tile tool pills overlap content and differ between tiles.**
- See: `shots/01-light-1440-default.png`. "Fit Front Side Top" and "− + Fit" are floating pills at the top right of each tile, over the model or drawing, with "Fit" in a different position in each.
- Why: consistency compounds (emil). Structure as information: tile tools belong to the tile's frame.
- Where: `panels/ViewerPanel.tsx:256-261`, `panels/DrawingPanel.tsx:239-243`, `css:245-249`.
- Fix: keep the pill (it is a good pattern for canvases), but anchor it bottom-right on both, and order it the same way: Fit first, then views or zoom. The tab bar's right side then holds only maximize, which keeps the tab strip clean.

**B7. The help tooltip: fine content, wrong origin, small trigger.**
- See: `shots/04-light-tooltip.png`. The tooltip anchors right and below (good) but animates from centre. The "?" circle is 14 px at 10 px type, next to an 11 px label.
- Why: emil, "make popovers origin-aware".
- Where: `css:359-360`.
- Fix: `transform-origin: top right` on `.help-tip`. With the title block (A5) the whole cell is the trigger, so the "?" can be dropped or reduced to a dotted underline on the label.

**B8. Tables: hover and selection fight; links are 14 px tall.**
- See: `shots/03-light-selected.png`, `shots/15-light-table.png`. Selected rows are `--hi-tint` with a red inset rule. Hover is `--tile`. Hovering a selected row replaces the tint with grey, so the selection disappears under the pointer. Shop links in "Where" are 14 px tall.
- Why: emil, "unseen details". State layering should be additive.
- Where: `css:283-285`.
- Fix: `table.data tbody tr.sel:hover td { background: color-mix(in srgb, var(--hi) 18%, transparent) }`. Give links `padding-block: 4px; margin-block: -4px` so their hit area reaches 22 px without changing the row height.

**B9. Dark mode: the regions merge completely.**
- See: `shots/01-dark-1440-default.png`, `shots/06-dark-sides-collapsed.png`. Panel #1b1a18 on frame #151413 (1.06). The 3D canvas, side panels, tab bars and header are one black field. The red active-tab rule is the only structure that pops.
- Why: as A2. Dark themes need more elevation steps, not fewer, because shadows don't read.
- Where: `css:22-33`.
- Fix: the three-step ground, frame and window from A2 (`#0f0e0d`, `#161514`, `#1f1d1b`) and `--line #34312c`. Raise the help modal and menus one more step (`#262421`), as the modal already does.

**B10. Tools page: nested headings inverted; the page doesn't use its width.**
- See: `shots/09-dark-tools-cadcraft.png`. "Setup notes (docs/02_SETUP.md)" (15/700 at 112 %) sits above "5. CADCraft MCP (set up 2026-11-10)" (16 px, from the markdown's h2), so the child is bigger than the parent. In `shots/09-light-tools-blender.png` the body is capped at 1040 px and left-aligned, leaving 380 px empty at the right.
- Why: type scale (A10). Frontend-design: line length under 80 ch is right for prose, but the page can use the side for the status and diagram.
- Where: `components/ToolPage.tsx:35-81`, `css:425-426`, `css:444-445`.
- Fix: shift markdown headings down a level (`h2` → `--fs-body`/700, `h3` → body/600) or render the extracted section without its own h2. Use a two-column layout at ≥ 1280: status and "Going to Bonsai and back" in a 360 px left column, diagram and setup notes on the right (diagram full width above the notes). The page header should match the project header's structure (project bar), so the Tools pages read as part of the same app.

**B11. Model project: the same proportions, plus a tall tree with no sense of scale.**
- See: `shots/10-light-model-project.png`. 512 elements as a flat class list in 320 px, with the model 548 px wide and small (the long drainage pipes make the sphere fit tiny).
- Why: as A1, A6, A12.
- Where: `App.tsx:64-70`, `panels/ElementsPanel.tsx:39-66`.
- Fix: the Elements tree in Inspect (right), no left panel, and box-projected fit. Group heads (class names) as `--fs-label` 600 with a count, collapsible, collapsed by default above about 50 elements per class.

**B12. Icon and label mismatches.**
- See: `shots/06-light-sides-collapsed.png`. Strip icons (sliders, info) vs toolbar icons (side-left, side-right). "Elements" heads the left panel for models but the toolbar calls it "Elements" while the strip says "Elements". Fine there, but for parametric projects it's "Inputs" vs "Inputs and elements".
- Why: frontend-design on writing, "one name per thing".
- Where: `App.tsx:44-47`, `components/Toolbar.tsx:80-82`, `141-142`.
- Fix: per A3: "Design" and "Inspect", the same icon in the strip and the switch.

### C. Motion and interaction (emil-design-eng)

**C1. Tooltips: fixed 500 ms delay with keyframes, no skip-delay, can clip at edges.**
- See: `shots/02-dark-hover-maximize.png`. Hovering along the tab bar, each tip waits 500 ms again. Tips centre under their trigger. "Hide Properties" at the right edge and "Full screen in the workspace" near it can run off-screen.
- Why: emil, "tooltips: skip delay on subsequent hovers" and "use CSS transitions over keyframes for interruptible UI". SPEC §7 item 9 already lists it.
- Where: `css:132-134` (`animation: tip .1s .5s both`).
- Fix: one JS tooltip (or Base UI or Radix) with a group delay: 500 ms for the first, 0 ms and no animation within 300 ms of the last closing. Collision-aware placement. Transition `opacity 125ms var(--ease-out), transform 125ms var(--ease-out)` from `scale(.97)`, with `transform-origin` toward the trigger.

**C2. Easing: one moderate curve for everything.**
- See: code. `--ease: cubic-bezier(.2,.7,.2,1)` (css:18) is used for press feedback, menus, modal and tooltip. The caret uses the default `ease` (css:167). No exit animation is defined (exits are instant, which is fine).
- Why: emil, "use custom easing curves; the built-in ones are too weak": strong ease-out for entering, ease for colour.
- Where: `css:18, 119-120, 167, 363-365, 459`.
- Fix: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for menus, tooltip, modal and press. Keep `background-color`/`color` transitions on plain `ease`. Caret: `transform 120ms var(--ease-out)`.

**C3. Press feedback is uneven.**
- See: code and hover shots. `.text-button`, `.icon-button`, `.tool`, `.side-strip`, `.help-target`, `.rail-initial`, `.section-toggle` and menu buttons scale to .97 (good, css:458-462). But `.link-button` (variant names, "More…", "decided: …", "Compare all", "load"), `.part-name`, table rows and `.variant-row` have no press state. Rail items, group heads and element rows get a background flash (css:463), which is fine for rows.
- Why: emil, "every pressable answers the press".
- Where: `css:116-117, 341-342, 458-463`.
- Fix: add `.link-button:active { opacity: .7 }` (scale on inline text looks odd) and `tr.pickable:active td { background: color-mix(in srgb, var(--fg) 8%, transparent) }`.

**C4. Hover isn't gated to fine pointers.**
- Where: every `:hover` in css (69, 77, 83, 111, 123, 148, 164, 248, 283, 315, 317, 327, 342, 357, 477).
- Why: emil, "touch devices trigger hover on tap". Low impact for a desktop tool, but iPad Safari is plausible for viewing.
- Fix: wrap the hover blocks in `@media (hover: hover) and (pointer: fine)`.

**C5. Dock feel: sashes are invisible until found; drop targets are faint.**
- See: `shots/02-light-hover-maximize.png`. Between tiles there's only the 1 px line, and the sash is `transparent` until hover. Dragging a tab shows an 8 % `--fg` overlay and a muted border.
- Why: emil, "unseen details". Resize affordance should be discoverable. A drag-target overlay that barely shows makes docking feel unsure ("did it take?").
- Where: `css:188-192, 208`.
- Fix: with the gutter from A2 the sash *is* the gutter (6 px, `col-resize` cursor), with a 2 px `--muted` centre line on hover. Drop overlay: `--dv-drag-over-background-color: color-mix(in srgb, var(--fg) 12%, transparent)` with a 2 px dashed `--fg` border (grey, per SPEC's rule that red isn't for drag). Animate the overlay's appearance with `opacity 120ms var(--ease-out)` only (frequent action, keep it short).

**C6. Maximize, panel hide and show, section collapse: instant (correct), but the region change isn't explained.**
- See: `shots/05-light-maximized.png`, `shots/06-light-sides-collapsed.png`.
- Why: emil's frequency table. These happen tens of times a day, so no animation is the right default. The one thing missing is a state indicator: when maximized, the tab bar's icon changes, but nothing else says "the other tiles are hidden".
- Fix: no motion. In the maximized state show a muted "3 more tiles · Esc to restore" at the tab bar's right, and make Escape restore. Also bind double-click as now.

**C7. Help modal: good entrance, scroll fade missing.**
- See: `shots/04-light-help-modal.png`, `shots/04-light-help-modal-scrolled.png`. Entrance `scale(.97)` and opacity in 220 ms, centred, sticky title: all correct per emil (modals stay centred). The lower content ("In this build") is cut at the modal's bottom edge with no hint that more is below (`shots/04-light-help-modal.png`, bottom right).
- Fix: a 24 px gradient mask at the bottom of `.help-inner` while it can scroll (`mask-image: linear-gradient(to bottom, #000 calc(100% - 24px), transparent)`, removed at the end via a scroll check or `animation-timeline: scroll()`).

**C8. Reduced motion: blanket zero.**
- Where: `css:331-334`.
- Why: emil, "reduced motion means fewer and gentler animations, not zero. Keep opacity transitions".
- Fix: under `prefers-reduced-motion`, remove transforms (`.menu`, `.help-modal`, `.help-tip`, press scale) but keep their opacity fades at 120 to 150 ms.

#### C-table (emil review format)

| Before | After | Why |
| --- | --- | --- |
| `[data-tip]:hover::after { animation: tip .1s .5s both }` (css:133) | JS tooltip with group delay: first 500 ms, then 0 ms and `transition-duration: 0ms` within 300 ms | Skip delay on subsequent hovers; keyframes aren't interruptible |
| `--ease: cubic-bezier(.2,.7,.2,1)` for everything (css:18) | `--ease-out: cubic-bezier(0.23,1,0.32,1)` for enter and press; `ease` for colour | Stronger ease-out reads as instant response |
| `.help-tip { animation: pop … }` with default origin (css:360) | `transform-origin: top right` | Popovers scale from their trigger |
| `.caret { transition: transform .12s }` (css:167) | `transition: transform 120ms var(--ease-out)` | Name the property and the curve |
| `.link-button` with no `:active` (css:116) | `.link-button:active { opacity: .7 }` | Every pressable answers the press |
| `table.data tbody tr:hover td { background: var(--tile) }` overrides `.sel` (css:283-284) | `tr.sel:hover td { background: color-mix(in srgb, var(--hi) 18%, transparent) }` | Hover must not hide the selection |
| `:hover` rules unconditioned | inside `@media (hover: hover) and (pointer: fine)` | Touch taps fire hover |
| `*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important }` (css:332) | Drop transforms only; keep opacity fades at 120 to 150 ms | Reduced motion means gentler, not none |
| `--dv-sash-color: transparent` (css:188) | 6 px gutter as the sash, 2 px `--muted` line on hover | The resize affordance must be findable |
| `--dv-drag-over-background-color: … 8%` (css:190) | 12 % and a 2 px dashed `--fg` border, `opacity 120ms var(--ease-out)` | The drop target must read clearly mid-drag |
| `selMat.color.copy(hi)` (ViewerPanel.tsx:160) | 45 % red mix plus a 2 px `--hi` edge overlay | Small parts findable, large parts don't flood |
| `HelpTip` `onFocus={show}` (HelpTip.tsx:25) | Skip `show()` once when focus is returned programmatically | Tooltip reappears over the dock after closing the modal |
| `.help-inner` cut at the bottom | Bottom mask while scrollable | Shows there's more below |

### D. Smaller observations (each low impact, listed for completeness)

1. The header subtitle (15 px) is larger than the body (13 to 14 px) and the same colour as labels. Fine, but in the title-block design make it `--fs-body` muted (css:91).
2. The `selection-chip` is a pill (`border-radius: 999px`, css:106), the only pill in the app among 4 px radii. As an Inspect-head element it should be a plain text plus ×.
3. `.num-field` has a `--bg` fill on the `--panel` panel: an inset look that is invisible (1.05) but adds a third grey in dark. With panels on `--bg` (A2) the field should be `--panel` (raised, as a sheet) with the `--control` border (css:229).
4. The model's sub-project visibility checkboxes use `accent-color: var(--fg)` (black ticks): good, keeps red for its four meanings (css:340, 483).
5. `.menu` shadow `0 10px 30px rgba(0,0,0,.14)` and help-tip the same: fine in light. In dark the shadow is invisible, so give dark menus a `--line` border plus the raised `#262421` fill (B9).
6. "about 1384 EUR": number formatting is right per SPEC, but in the title block "≈ 1384 €" saves width and reads faster. "EUR" is used elsewhere through `Intl` as "€22.00", which is inconsistent with "EUR" in the header.
7. `rail-status` truncates with an ellipsis ("architecture and MEP built (2026-1…"). With the rail collapsed by default this goes away. On a home view give it two lines.
8. The status bar's "(lab.ifc check)" is internal vocabulary. "model check: IFC4, 0 issues, 76 of 76 triangulated" says it in user terms (frontend-design writing guidance). SPEC rule 4 is about build text, not app text.
9. Dockview's tab overflow dropdown (`shots/13-light-tab-overflow.png`) is unstyled beyond colours: tight 28 px rows with full-width rules, no hover style consistent with `.menu`. Map its classes (`.dv-tabs-overflow-dropdown-*`) to the `.menu` look.
10. Focus rings are consistently 2 px `--fg` with the right offsets (`shots/03-light-focus-after-tab.png`): good, keep.

---

## 4. Things to keep

1. **The token system and its rules**: warm paper, ink, one Swiss red with exactly four meanings, black checkboxes, wood colours in drawings, tabular figures, units in headers. It's disciplined and specific (SPEC §2 rules, §3).
2. **Archivo wide** for the project name and the modal titles. The 125 % stretch at 760 is the strongest typographic voice in the app. Use it a little more (title-block values, Compare column names), not less.
3. **The help modal and its storyboards** (`shots/04-light-help-modal.png`, `shots/04-dark-help-modal.png`): five axonometric frames, big step numbers, one red accent, a plain-language glossary beside the text. This is the one place where the app has a real point of view, grounded in architecture (the BIG-diagram reference) and not a template. Its hierarchy (display title → lead → storyboard → two-column body) is what the main screen lacks.
4. **The Tools page's connection diagram** (`shots/09-light-tools-blender.png`): right-angle routes, the app's path in red, labels off the lines. Clean and on-brand.
5. **Linked selection everywhere**, with hover tint in 3D and the status bar naming the element under the pointer.
6. **Keyboard and focus work**: focus rings, menu-button pattern, keyboard resize, modal focus return. Fix B1, keep the rest.
7. **No animation on frequent actions** (maximize, panel toggles, section collapse, selection). That's correct per emil's frequency table.
8. **The menu's pop** (150 ms, `scale(.96)`, top-left origin) and the modal entrance: correct origin and duration.
9. **Variants as versioned files and Compare on one shared camera**: the feature design is strong; only its placement and layout need work (A9, B2).

---

## 5. Verdict on the aesthetic

At the token level, workbench has a committed aesthetic, not a generic one. The palette, the single Archivo family with its wide display cut, the rationed Swiss red and the rule-bound use of colour are choices made for this brief. Frontend-design's calibration list would flag the warm-cream ground (#f3efe6, almost exactly the "generated" #F4F1EA) as a default, but the brief pins it (Locus's tokens), and the red is a true Swiss red, not the terracotta tell, so it stands. Where the app falls back on defaults is the **composition**. It's dockview's stock grid between two stock sidebars, with hairlines on every edge and no elevation, scale or position doing hierarchical work. That's why it reads as "a patch of tiles". The help storyboards show the app can be specific: they borrow an architect's drawing language and use it with conviction. The main screen should do the same, once. Make the verdict a **drawing title block**, make the workspace a raised sheet on a darker table, split the side panels into "change" (left) and "inspect" (right), and keep everything else quiet. Spend the boldness on the title block and the figure-ground step, and the existing tokens will finally have a structure worthy of them.

# Web Interface Guidelines audit: workbench-front (second pass)

Rules: the bundled `web-design-guidelines` snapshot (vercel-labs/web-interface-guidelines@434b7f9, `references/command.md`), with no network fetch. Every rule was applied to every file: index.html, src/styles.css and all 38 .ts/.tsx files under src/, including the new panels/VariantsPanel.tsx, panels/ComparePanel.tsx and viewer/fit.ts. Paths are relative to `apps/workbench/workbench-front/`. Report only: no files were changed.

Each line ends with the rule it falls under, in [brackets]. Lines starting with ✓ are passes worth noting. A tag starting "Outside rules" marks something the bundled rules don't name but that matters here (text contrast, real bugs). Contrast figures are computed WCAG ratios from the tokens in styles.css.

# Findings by file

## index.html

index.html:3 - no `<meta name="theme-color">` matching --bg (#f3efe6 light / #151413 dark, two metas with `media`) [Dark Mode: theme-color]
index.html:3 - Archivo Variable not preloaded; bundled locally by @fontsource (font-display: swap), so cost is minimal [Performance: font preload]
index.html:7 - `<title>` fixed to "workbench"; never set per project/tool (document.title unused anywhere), so tabs/history all read the same [Navigation & State: URL/state]
index.html:6 - ✓ `color-scheme: light dark`; ✓ viewport allows zoom; ✓ pre-paint theme script wrapped in try

## src/styles.css

src/styles.css:39 - no `-webkit-tap-highlight-color` set (touch only; n/a for desktop) [Touch: tap-highlight]
src/styles.css:39 - no `touch-action: manipulation` on controls (touch only; n/a) [Touch: touch-action]
src/styles.css:123 - `.menu button:focus` paints the background: use `:focus-visible` (roving focus makes this mostly harmless) [Focus: focus-visible over focus]
src/styles.css:133 - `[data-tip]` tooltips are `white-space: nowrap`, centred under the control: clipped at the window's left edge (collapsed rail initials, Rail.tsx:97) and inside tiles' `overflow: hidden` (MaximizeAction at a tile's right edge) [Layout: overflow]
src/styles.css:156 - `.side-handle:focus-visible { outline: none }`: replacement is the same 2px muted line as `:hover`, so focus is no more prominent than hover [Hover: states increase contrast]
src/styles.css:156 - `outline: none` on the resize handle; replacement exists but equals hover (see above) [Focus: outline-none]
src/styles.css:185 - dockview tab focus ring (`.dv-tab:focus-visible::after { outline: 1px solid var(--dv-tab-divider-color) }`, dockview.css:115) uses `--line`: #d9d2c4 on #f3efe6 = 1.31:1, #302d29 on #151413 = 1.34:1. Focused tabs are effectively invisible; override with `outline: 2px solid var(--fg)` [Focus: visible focus]
src/styles.css:213 - `.banner.error`: --hi text on --hi-tint = 3.87:1 in light (needs 4.5:1 at 14px); used at InputsPanel.tsx:90, VariantsPanel.tsx:87, ComparePanel.tsx:261. Darken the text or drop the tint [Outside rules: text contrast (WCAG 1.4.3)]
src/styles.css:232 - `.num-field input { outline: none }`: ✓ replaced by `.num-field:focus-within` border + ring (:230)
src/styles.css:243 - `svg [data-id]:focus-visible { outline: none }`: replacement `.kfocus rect` (:244) loses to `.sel rect` (:267, same specificity, later), so a selected shape under keyboard focus gets a red stroke, not the ink ring; and only `<rect>` shapes get any ring (paths/lines/polygons none) [Focus: visible focus]
src/styles.css:252 - drawing pan is drag-only: arrows step through shapes, no keyboard pan (Shift+arrows free) [Touch: gesture alternatives]
src/styles.css:275 - sticky `table.data th` covers rows reached by Tab (TableView rows are tab stops): no `scroll-padding-top` on `.panel-scroll` / `.table-frame` or `scroll-margin-top` on `tr.pickable` [Focus: sticky covers focus]
src/styles.css:276 - `table.data td` `max-width: 46ch` but only the first column gets `overflow-wrap`; a long unbroken token (URL, GlobalId, spec) in another column overflows its cell [Content: long content]
src/styles.css:283 - `tbody tr:hover td` (0,2,4) beats `tr.sel td` (0,2,3): hovering a selected row hides its selection tint [Hover: states increase contrast]
src/styles.css:321 - `.devpanel-list` scroller without `overscroll-behavior: contain` (dev only; page cannot scroll anyway) [Touch: overscroll contain]
src/styles.css:331 - ✓ `prefers-reduced-motion` kills all animation/transition and stills the loading line
src/styles.css:339 - `.part-toggle` label wraps only the checkbox; the visible part name is a separate button (select), so the name isn't a hit target for the checkbox (deliberate; ✓ 22px target) [Forms: checkbox hit target]
src/styles.css:351 - `.image-panel iframe { background: #fff }` hardcoded: a white slab in dark mode before/around the PDF [Dark Mode: theming]
src/styles.css:371 - `.help-head h2:focus { outline: none }`: programmatic focus target (tabIndex -1), not interactive; acceptable [Focus: outline-none]
src/styles.css:421 - `.bonsai-msg` `white-space: nowrap`, no `min-width: 0`/ellipsis: the long error ("… Is Blender open with its MCP server started? See Tools, Blender and Bonsai.") runs off the toolbar and is clipped [Content: truncate]
src/styles.css:459 - transitions `background-color` and `color` (not compositor-only); fine at .12s, but strictly the rule says transform/opacity [Animation: transform/opacity only]
src/styles.css:474 - `.variant-row` checkboxes are bare 13px native boxes; labels are aria-label only (see VariantsPanel) [Forms: checkbox hit target]
src/styles.css:487 - sticky `.compare-bar` can cover column buttons when Shift+Tab scrolls back up in `.compare`: add `scroll-padding-top` to `.compare` [Focus: sticky covers focus]
src/styles.css:492 - `.compare-head h2` no `overflow-wrap`: a long variant name pushes the × out of a 170px column [Content: long content]
src/styles.css:500 - differing values in Compare marked by `font-weight: 650` only (weak cue; no colour, marker or sr text) [Hover: states increase contrast]
src/styles.css:113 - disabled `.text-button` at muted × .55 opacity = 2.29:1 light / 2.56:1 dark (WCAG exempts disabled; legibility still poor for a "why disabled" scan) [Outside rules: text contrast (WCAG 1.4.3)]
src/styles.css:44 - ✓ global `:focus-visible` ring; ✓ all `all: unset` controls get a ring back at :453-456; ✓ no `transition: all`; ✓ headings `text-wrap: balance`; ✓ tabular-nums on tables, summary, compare; ✓ selects have explicit bg + color; ✓ `color-scheme` set per theme; ✓ `.help-inner` overscroll contain; ✓ menu `transform-origin`

## src/App.tsx

src/App.tsx:35 - ✓ skip link focuses #workspace
src/App.tsx:23 - Escape clears the selection globally with no undo (cheap state; acceptable) [Navigation & State: destructive]
src/App.tsx:55 - "Variants" section count reads `variants.length` while VariantsPanel may render null (no description yet): count with an empty body [Content: empty states]

## src/main.tsx

✓ pass

## src/globals.d.ts

✓ pass

## src/api.ts

src/api.ts:54 - "the back end answered something unreadable": no next step (e.g. "check the back end log / restart ./dev.sh") [Copy: error fix]
src/api.ts:74 - "doc not found": no next step (which file, where) [Copy: error fix]

## src/store.tsx

src/store.tsx:116 - `?select=` is read from the URL but never written back: selection, Compare columns, current variant, open side panels are not in the URL (only localStorage) [Navigation & State: URL/state]
src/store.tsx:230 - project switches use `replaceState` (Rail links preventDefault): Back does not return to the previous project; only Tools pages push history [Navigation & State: URL/state]
src/store.tsx:303 - `loadValues` overwrites the current inputs with no confirm and no undo, even when they are unsaved ("dirty"); callers VariantsPanel.tsx:93/:103/:117, ComparePanel.tsx:281 [Navigation & State: destructive]
src/store.tsx:289 - every valid keystroke in a number field updates the one store context: App, Header, Toolbar, Variants, Compare and every useStore consumer re-render per keystroke (build itself is debounced 300 ms) [Performance: controlled inputs cheap]
src/store.tsx:346 - ✓ theme choice persisted, data-theme set synchronously

## src/types.ts

✓ pass

## src/components/BonsaiGroup.tsx

src/components/BonsaiGroup.tsx:16 - each message's 7 s timer is never cleared: an earlier timer wipes a newer message early; also fires after unmount [Outside rules: bug]
src/components/BonsaiGroup.tsx:36 - disabled buttons explain themselves only via `title` (:36, :45, :49): unreachable by keyboard (disabled = not focusable); use `aria-disabled` + visible/sr text [Accessibility: keyboard]
src/components/BonsaiGroup.tsx:49 - "Bonsai's" straight apostrophe → ’ [Typography: curly quotes]
src/components/BonsaiGroup.tsx:54 - long messages nowrap, clipped (styles.css:421) [Content: truncate]
src/components/BonsaiGroup.tsx:43 - ✓ "Opening…", "Sending…", "Reading…"; ✓ confirm before replacing Bonsai's file (:40); ✓ role=status always mounted

## src/components/ConnectionDiagram.tsx

src/components/ConnectionDiagram.tsx:28 - code tokens/identifiers in SVG text ("cadcraft-cli mcp", "TCP 127.0.0.1:7979", "build.py", "lab.blender_mcp", "mcp-for-blender 2.2.7") lack `translate="no"` [Locale: translate=no]
src/components/ConnectionDiagram.tsx:60 - "the lab's Python" straight apostrophe [Typography: curly quotes]
src/components/ConnectionDiagram.tsx:28 - ✓ role=img + aria-label, figcaption

## src/components/DevPanel.tsx

src/components/DevPanel.tsx:34 - `toLocaleTimeString()` → `Intl.DateTimeFormat` (dev only) [Locale: Intl dates]
src/components/DevPanel.tsx:37 - "{ms} ms" without nbsp (dev only) [Typography: nbsp]
src/components/DevPanel.tsx:31 - up to 200 rows `.map()` without virtualization (dev only) [Performance: virtualize]
src/components/DevPanel.tsx:23 - overlay: no Escape to close, focus not moved in or returned (dev only) [Accessibility: keyboard]
src/components/DevPanel.tsx:27 - "Clear", "Close": unspecific labels; Clear wipes the log immediately (dev only) [Copy: specific labels]

## src/components/Header.tsx

src/components/Header.tsx:15 - `role="list"` / `role="listitem"` on divs: use `<ul>`/`<li>` or `<dl>` [Accessibility: semantic HTML]
src/components/Header.tsx:9 - rebuilds with an existing result are silent to AT: the loading line is aria-hidden and the StatusBar only says "Building…" when there's no result [Accessibility: aria-live]
src/components/Header.tsx:22 - summary values arrive as preformatted strings from the back end: formatting can't follow `Intl` here (check the Python side) [Locale: Intl numbers]
src/components/Header.tsx:11 - ✓ h1, ✓ tabular-nums, ✓ dots aria-hidden with text

## src/components/HelpModal.tsx

src/components/HelpModal.tsx:56 - headings "Words", "In this build": sentence case, not Title Case (house style; see Copy note at the end) [Copy: Title Case]
src/components/HelpModal.tsx:34 - ✓ showModal, Escape/backdrop close, focus to heading, focus returned; ✓ close button aria-label; ✓ overscroll contained

## src/components/HelpTip.tsx

src/components/HelpTip.tsx:37 - `role="tooltip"` holds an interactive "More…" button; tooltips must not contain focusables: use a non-modal popover/disclosure (`aria-expanded`) [Accessibility: semantic HTML]
src/components/HelpTip.tsx:25 - ✓ Escape dismisses only the tip (WCAG 1.4.13); ✓ hover persistence; ✓ "More…"

## src/components/MaximizeAction.tsx

src/components/MaximizeAction.tsx:15 - toggle without `aria-pressed` (label flips instead: acceptable) [Accessibility: semantic HTML]
src/components/MaximizeAction.tsx:15 - ✓ aria-label, ✓ icon aria-hidden

## src/components/Rail.tsx

src/components/Rail.tsx:47 - collapse toggle lacks `aria-expanded` (+ `aria-controls`) [Accessibility: semantic HTML]
src/components/Rail.tsx:52 - `<nav>` unnamed while :94 nav and the `<aside>` (:44) are both "Projects": duplicate/missing landmark names [Accessibility: semantic HTML]
src/components/Rail.tsx:58 - `<h2>` groups come before the page `<h1>` in DOM order (rail precedes main) [Accessibility: headings]
src/components/Rail.tsx:55 - `projects = []` renders no message ("No projects found in projects/") [Content: empty states]
src/components/Rail.tsx:97 - `data-tip` on 34px initials at x≈10: centred nowrap tooltip clipped at the window's left edge [Layout: overflow]
src/components/Rail.tsx:113 - "design-build-lab" brand/version text lacks `translate="no"` [Locale: translate=no]
src/components/Rail.tsx:18 - `localStorage` read/write without try (:18, :24); store.tsx wraps its own [Outside rules: robustness]
src/components/Rail.tsx:60 - ✓ real `<a href>` with modifier/middle-click passthrough; ✓ aria-current; ✓ theme radiogroup with roving tabindex + arrows; ✓ "Loading projects…"

## src/components/SidePanel.tsx

src/components/SidePanel.tsx:75 - separator focus looks the same as hover (styles.css:156) [Focus: visible focus]
src/components/SidePanel.tsx:103 - section toggle has `aria-expanded` but no `aria-controls` (low) [Accessibility: semantic HTML]
src/components/SidePanel.tsx:29 - writes localStorage on every width change, i.e. every pointermove while dragging, and re-renders all panel children per move [Performance: batch DOM]
src/components/SidePanel.tsx:41 - ✓ drag has keyboard alternative (arrows, Home, End, Enter); ✓ user-select none while dragging; ✓ separator role/value

## src/components/StatusBar.tsx

src/components/StatusBar.tsx:22 - "{n} issues", "{n} failed": no singular ("1 issues") [Copy: numerals/counts]
src/components/StatusBar.tsx:11 - `aria-live` region re-announces the whole check line on every rebuild (each input change): chatty; announce only changes of state [Accessibility: aria-live]
src/components/StatusBar.tsx:16 - ✓ "Building…", ✓ truncation with title on the error

## src/components/Storyboard.tsx

src/components/Storyboard.tsx:31 - svg `aria-label` repeats the caption printed right below (:32): read twice; mark the svg `aria-hidden` or give it a short alt [Accessibility: decorative aria-hidden]
src/components/Storyboard.tsx:36 - `<figcaption>` rendered empty when `data.caption` is missing [Content: empty states]
src/components/Storyboard.tsx:31 - each frame's SVG defines `<marker id="iso-head">` (iso.ts:136): five duplicate ids in one document [Outside rules: HTML validity]

## src/components/ToolPage.tsx

src/components/ToolPage.tsx:23 - CADCraft status is `null` until the first fetch, so the page first says "Not connected" before it knows [Content: empty states]
src/components/ToolPage.tsx:79 - setup notes area is empty while the doc loads (no "Reading docs/02_SETUP.md…") [Content: empty states]
src/components/ToolPage.tsx:79 - injected markdown starts with its own `## 4. Blender MCP` under the `<h2>` "Setup notes": two h2 in a row / hierarchy break [Accessibility: headings]
src/components/ToolPage.tsx:49 - "Ask Blender for its versions" disabled with no explanation available to keyboard users [Accessibility: keyboard]
src/components/ToolPage.tsx:72 - "project's" straight apostrophe [Typography: curly quotes]
src/components/ToolPage.tsx:44 - ✓ `translate="no"` on the command; ✓ role=status; ✓ "Asking Blender…"

## src/components/Toolbar.tsx

src/components/Toolbar.tsx:78 - `role="toolbar"` without the toolbar keyboard model (arrow keys, one tab stop): every control is a tab stop; drop the role or implement roving focus [Accessibility: semantic HTML]
src/components/Toolbar.tsx:123 - model `<select>` without `name` [Forms: name/autocomplete]
src/components/Toolbar.tsx:127 - download link's accessible name is "IFC": say "Download IFC" (icon carries the verb only visually) [Copy: specific labels]
src/components/Toolbar.tsx:115 - "Fit 3D", "Reset layout", "Undo the reset", "Views": sentence case, not Title Case [Copy: Title Case]
src/components/Toolbar.tsx:90 - ✓ menu-button pattern (focus in, arrows, Home/End, Escape returns, Tab closes); ✓ Reset layout has a 10 s undo; ✓ aria-pressed toggles; ✓ select bg/colour explicit

## src/components/Workspace.tsx

src/components/Workspace.tsx:92 - `aria-label` on a generic `<div>` is ignored by AT: add `role="region"` [Accessibility: semantic HTML]
src/components/Workspace.tsx:143 - splitting/re-docking tiles is drag-only (dockview): no keyboard alternative beyond Views menu + Reset layout [Touch: gesture alternatives]
src/components/Workspace.tsx:105 - `localStorage` without try (:105, :111, :121, :75) [Outside rules: robustness]
src/components/Workspace.tsx:151 - ✓ watermark empty states ("Building the first version…")

## src/components/icons.tsx

✓ pass (aria-hidden + focusable=false on every icon)

## src/panels/ChecksPanel.tsx

src/panels/ChecksPanel.tsx:21 - "{n} validation issues", "{n} elements triangulated": no singular forms [Copy: numerals/counts]
src/panels/ChecksPanel.tsx:22 - "lab's" straight apostrophe [Typography: curly quotes]
src/panels/ChecksPanel.tsx:7 - ✓ "Building…", ✓ text + dot (not colour only)

## src/panels/ComparePanel.tsx

src/panels/ComparePanel.tsx:93 - mini 3D views orbit by drag only: canvas not focusable, no `listenToKeyEvents`; Fit/Front/Top only give fixed views [Touch: gesture alternatives]
src/panels/ComparePanel.tsx:140 - edge colour/opacity read only on load and on visibility changes: a system dark/light switch (theme = "system") leaves the old ink on the edges; ViewerPanel.tsx:170 listens, this doesn't [Dark Mode: theming]
src/panels/ComparePanel.tsx:173 - loading/error note has no `role="status"` (ViewerPanel has one) [Accessibility: aria-live]
src/panels/ComparePanel.tsx:173 - "The model did not load": no reason, no next step [Copy: error fix]
src/panels/ComparePanel.tsx:180 - number + unit joined with a plain space → ` ` (`2305 mm`) [Typography: nbsp]
src/panels/ComparePanel.tsx:180 - `new Intl.NumberFormat(...)` built on every call: hoist (as InputsPanel.tsx:9) [Outside rules: perf]
src/panels/ComparePanel.tsx:180 - `String(v).replace(/x/g, " × ")` rewrites every "x" in any string value (today's choices "30x10" ok; "box", "flex" would break); match `^\d+x\d+$` only [Content: user-generated content]
src/panels/ComparePanel.tsx:238 - Fit/Front/Top: no Side, unlike the main 3D view (ViewerPanel.tsx:259) [Outside rules: consistency]
src/panels/ComparePanel.tsx:240 - "Clear" empties the comparison immediately, no undo; label unspecific ("Clear the comparison") [Navigation & State: destructive]
src/panels/ComparePanel.tsx:247 - `partOf` Map rebuilt per column on every render → MiniViewer's `[hidden, partOf]` effect re-runs (traverses meshes, re-renders) on every ComparePanel render [Outside rules: perf]
src/panels/ComparePanel.tsx:253 - long `c.label` has no wrap/truncate (styles.css:492) [Content: long content]
src/panels/ComparePanel.tsx:261 - build error banner: low contrast (styles.css:213) and not announced (no `role="alert"`/live region) [Accessibility: aria-live]
src/panels/ComparePanel.tsx:281 - "Use these inputs" overwrites unsaved inputs with no confirm/undo (store.tsx:303) [Navigation & State: destructive]
src/panels/ComparePanel.tsx:282 - "workspace's" straight apostrophe in title [Typography: curly quotes]
src/panels/ComparePanel.tsx:304 - numeric cells in the "Inputs that differ" table not right-aligned (no `num` class, unlike TableView) [Typography: tabular-nums]
src/panels/ComparePanel.tsx:290 - "Inputs that differ", "Use these inputs": sentence case [Copy: Title Case]
src/panels/ComparePanel.tsx:215 - ✓ empty states with a clear next step; ✓ remove buttons aria-label; ✓ "Building…", "Loading…"; ✓ Intl for numbers; ✓ `th scope`

## src/panels/DrawingPanel.tsx

src/panels/DrawingPanel.tsx:55 - `apply()` writes `viewBox` then reads `clientWidth/clientHeight` (forced layout), then rewrites every `<text>` font-size; runs on every wheel and pointermove without rAF [Performance: batch DOM]
src/panels/DrawingPanel.tsx:139 - arrow-stepping to a shape outside the current view doesn't pan to it: the keyboard-focused shape can be off-screen [Focus: focused element visible]
src/panels/DrawingPanel.tsx:129 - no keyboard pan (arrows step shapes); drag is the only way to pan [Touch: gesture alternatives]
src/panels/DrawingPanel.tsx:242 - "Fit" button has only `title` (fine: visible text); ✓ zoom buttons aria-label
src/panels/DrawingPanel.tsx:238 - ✓ aria-live for the stepped element; ✓ focusable sheet with instructions in aria-label; ✓ Enter/Space select

## src/panels/ElementsPanel.tsx

src/panels/ElementsPanel.tsx:43 - a filter that matches nothing renders an empty list: show "No elements match "…"" + clear [Content: empty states]
src/panels/ElementsPanel.tsx:49 - every element `.map()`ped without virtualization (model-only projects can hold hundreds to thousands) [Performance: virtualize]
src/panels/ElementsPanel.tsx:53 - selected state shown by class only: add `aria-pressed` (or listbox + `aria-selected`) [Accessibility: semantic HTML]
src/panels/ElementsPanel.tsx:55 - hover highlight (`onPointerEnter`) has no keyboard twin: focusing an item doesn't highlight it in 3D/drawings (DrawingPanel does) [Accessibility: keyboard]
src/panels/ElementsPanel.tsx:58 - names truncated with ellipsis (styles.css:316) and no `title` [Content: truncate]
src/panels/ElementsPanel.tsx:45 - class heading adds with Shift/Cmd but not Ctrl (:53 accepts Ctrl; also PartsPanel.tsx:18) [Outside rules: consistency]
src/panels/ElementsPanel.tsx:41 - ✓ search input: name, autocomplete off, spellCheck false, aria-label, placeholder ends with "…"

## src/panels/ImagePanel.tsx

src/panels/ImagePanel.tsx:15 - `<img>` without `width`/`height` (panel is fixed-size, so no real CLS) [Images: dimensions]
src/panels/ImagePanel.tsx:15 - no `onError` state: a missing file shows a broken image [Content: empty states]
src/panels/ImagePanel.tsx:13 - ✓ iframe title; ✓ alt

## src/panels/InputsPanel.tsx

src/panels/InputsPanel.tsx:11 - `choiceLabel` replaces every "x" (same as ComparePanel.tsx:180) and shows raw keys: corner choices read "liftlid", "cubbies" in the select and as Compare column labels; build.py has human titles ("1. Open bin …") [Content: user-generated content]
src/panels/InputsPanel.tsx:29 - range message `${p.min} to ${p.max}` prints "null to 500" when one bound is missing, and bypasses `num.format` [Locale: Intl numbers]
src/panels/InputsPanel.tsx:53 - field error is `role="alert"` (assertive) and fires on every invalid keystroke: use polite [Accessibility: aria-live]
src/panels/InputsPanel.tsx:107 - `<h3>` part titles with no `<h2>` above them in the panel [Accessibility: headings]
src/panels/InputsPanel.tsx:143 - "decided: 2305" button: name doesn't say what it does ("Set Shelf depth back to 2305") [Copy: specific labels]
src/panels/InputsPanel.tsx:71 - `localStorage.setItem` without try [Outside rules: robustness]
src/panels/InputsPanel.tsx:100 - "Reset to decided values", "Undo the reset": sentence case [Copy: Title Case]
src/panels/InputsPanel.tsx:33 - ✓ type=number + inputMode decimal, name, autocomplete off, aria-invalid, aria-describedby, inline error, revert on blur; ✓ label htmlFor; ✓ reset has undo; ✓ Intl.NumberFormat without grouping

## src/panels/PartsPanel.tsx

src/panels/PartsPanel.tsx:18 - Shift/Cmd add, not Ctrl (inconsistent with tables/drawings) [Outside rules: consistency]
src/panels/PartsPanel.tsx:16 - ✓ checkbox aria-label, 22px label target

## src/panels/PropertiesPanel.tsx

src/panels/PropertiesPanel.tsx:103 - IFC property values printed raw (ifc.ts:140 `String(val)`): lengths/areas/volumes show float noise like 0.018000000000000002; format numbers with Intl and keep the unit [Locale: Intl numbers]
src/panels/PropertiesPanel.tsx:42 - no loading state while the IFC properties are read (one element) [Content: empty states]
src/panels/PropertiesPanel.tsx:99 - external link opens a new tab with no cue (icon or sr text) [Accessibility: semantic HTML]
src/panels/PropertiesPanel.tsx:4 - ✓ Intl number/currency/date; ✓ nbsp before mm; ✓ empty state; ✓ `th scope`; ✓ caps the list at 200 with a note

## src/panels/TablePanel.tsx

✓ pass

## src/panels/TableView.tsx

src/panels/TableView.tsx:47 - clickable `<tr>` (tabIndex + Enter/Space ✓) with `aria-selected`, which is not allowed on rows of a plain table: use `role="grid"` or `aria-pressed` on a cell button [Accessibility: semantic HTML]
src/panels/TableView.tsx:55 - rows reached by Tab can sit under the sticky header (styles.css:275) [Focus: sticky covers focus]
src/panels/TableView.tsx:44 - rows `.map()`ped without virtualization (fine below ~50; cut lists may exceed) [Performance: virtualize]
src/panels/TableView.tsx:7 - ✓ Intl, ✓ right-aligned numeric columns with units in header, ✓ empty row, ✓ pass/fail as text + dot

## src/panels/VariantsPanel.tsx

src/panels/VariantsPanel.tsx:25 - returns `null` while the description loads: the "Variants" section is an empty box [Content: empty states]
src/panels/VariantsPanel.tsx:31 - picking a 7th silently drops the oldest pick (`slice(-6)`): say so [Outside rules: feedback]
src/panels/VariantsPanel.tsx:72 - "Save as variant…" opens the form but has no `aria-expanded` [Accessibility: semantic HTML]
src/panels/VariantsPanel.tsx:71 - "Save version" disabled; reason only in `title` (unreachable by keyboard) [Accessibility: keyboard]
src/panels/VariantsPanel.tsx:77 - placeholder "e.g. Corner with a door" doesn't end with "…" [Forms: placeholders]
src/panels/VariantsPanel.tsx:79 - placeholder "what changed, e.g. deeper bench" doesn't end with "…" [Forms: placeholders]
src/panels/VariantsPanel.tsx:77 - `autoFocus`: justified (opened on demand, desktop, one field) ✓
src/panels/VariantsPanel.tsx:81 - submit disabled until a name is typed: keep it enabled and show the inline error on submit [Forms: submit enabled]
src/panels/VariantsPanel.tsx:75 - form has no Escape-to-cancel (App ignores Escape in inputs) [Accessibility: keyboard]
src/panels/VariantsPanel.tsx:58 - "could not save": no next step [Copy: error fix]
src/panels/VariantsPanel.tsx:87 - variants load error banner: no live region, low contrast (styles.css:213) [Accessibility: aria-live]
src/panels/VariantsPanel.tsx:91 - checkbox has aria-label only; the visible "Current inputs"/"Decided design" text (:92) is a plain span, a dead zone: wrap both in `<label>` [Forms: checkbox hit target]
src/panels/VariantsPanel.tsx:93 - "load": lowercase, unspecific ("Load the decided design"); overwrites unsaved inputs without confirm/undo [Navigation & State: destructive]
src/panels/VariantsPanel.tsx:103 - clicking a variant name overwrites unsaved inputs without confirm/undo [Navigation & State: destructive]
src/panels/VariantsPanel.tsx:105 - `aria-label="3 versions of X"` hides the visible text "v3" (label-in-name, WCAG 2.5.3): include "v3" [Accessibility: icon aria-label]
src/panels/VariantsPanel.tsx:108 - delete uses the × "close/remove" glyph (same as Compare's remove): ambiguous; ✓ confirm dialog; "version(s)" → proper plural [Copy: specific labels]
src/panels/VariantsPanel.tsx:117 - loading a version overwrites unsaved inputs without confirm/undo [Navigation & State: destructive]
src/panels/VariantsPanel.tsx:118 - version message truncated (styles.css:482) and its `title` is a generic hint, not the full message [Content: truncate]
src/panels/VariantsPanel.tsx:134 - "Save version", "Save as variant…", "Untick all": sentence case [Copy: Title Case]
src/panels/VariantsPanel.tsx:8 - ✓ Intl.DateTimeFormat; ✓ "Saving…"; ✓ inline error role=alert; ✓ inputs named, autocomplete off, maxLength; ✓ labels wrap inputs; ✓ empty state copy; ✓ `<ol reversed>`

## src/panels/ViewerPanel.tsx

src/panels/ViewerPanel.tsx:53 - focusable canvas with `role="img"` (a non-interactive role on an interactive element): use `role="application"` + `aria-roledescription="3D view"` or a group [Accessibility: semantic HTML]
src/panels/ViewerPanel.tsx:264 - error state shows `e.message` ("model not found (404)") with no next step (Rebuild / check the back end) [Copy: error fix]
src/panels/ViewerPanel.tsx:54 - ✓ keyboard pan/orbit, instructions in the label; ✓ role=status loading note; ✓ theme changes repaint (:170); ✓ no camera animation; ✓ layout reads in ResizeObserver/rAF, not render

## src/viewer/concepts.ts

src/viewer/concepts.ts:64 - `${d.limit} mm`, `${d.droop} mm`: back-end numbers printed raw (decimals unformatted) and without nbsp; also :69, :127, :131 [Locale: Intl numbers]
src/viewer/concepts.ts:247 - `${d.total} EUR`: use the same `Intl.NumberFormat(currency EUR)` as PropertiesPanel [Locale: Intl numbers]
src/viewer/concepts.ts:254 - `${n} %` with a plain space → nbsp [Typography: nbsp]
src/viewer/concepts.ts:321 - "What's", "store's" straight apostrophes [Typography: curly quotes]

## src/viewer/iso.ts

src/viewer/iso.ts:136 - fixed `id="iso-head"` marker in every generated SVG: duplicate ids when frames share a page (Storyboard) [Outside rules: HTML validity]
src/viewer/iso.ts:130 - ✓ text escaped

## src/viewer/ifc.ts

src/viewer/ifc.ts:140 - property values `str(val)`: numbers not formatted (see PropertiesPanel) [Locale: Intl numbers]
src/viewer/ifc.ts:38 - "model not found (404)": no next step [Copy: error fix]

## src/viewer/fit.ts

✓ pass (math only, no DOM or copy)

# Ranked: what matters for a local desktop tool used by one engineer

This list leaves out SEO, mobile and touch, and treats keyboard, focus, contrast, number formatting, reduced motion and dark mode as the things that count.

1. **Dockview tab focus is invisible.** src/styles.css:185 sets `--dv-tab-divider-color: var(--line)`, and dockview draws the focused-tab outline in that colour: 1px at 1.31:1 (light) and 1.34:1 (dark). Keyboard users can't see which tab has focus. Override `.wb-dock .dv-tab:focus-visible::after` with a 2px `var(--fg)` outline.
2. **Loading a variant, version, decided design or Compare column silently discards unsaved inputs.** This happens at store.tsx:303 through VariantsPanel.tsx:93/:103/:117 and ComparePanel.tsx:281. There's no confirm and no undo, although Reset already has the undo pattern. Reuse it: keep the previous values and show an "Undo" for about 10 s.
3. **IFC property values show raw floats.** ifc.ts:140 → PropertiesPanel.tsx:103 prints lengths, areas and volumes like `0.018000000000000002`. Format them with Intl.NumberFormat (and units) as the rest of the panel already does.
4. **Error banner text fails contrast.** `.banner.error` at styles.css:213 is 3.87:1 in light mode (needs 4.5:1). It's the main build-failure message: InputsPanel.tsx:90, VariantsPanel.tsx:87, ComparePanel.tsx:261.
5. **Sticky table header covers keyboard-focused rows.** styles.css:275 with TableView.tsx:55; the same happens with the Compare bar at styles.css:487. Add `scroll-padding-top` to the scrollers (or `scroll-margin-top` on `tr.pickable`).
6. **Drawing keyboard focus.** The `.kfocus` ring loses to `.sel` and only rects get it (styles.css:243/:244/:267). Arrow-stepping doesn't pan the off-screen shape into view (DrawingPanel.tsx:139), and there is no keyboard pan (DrawingPanel.tsx:129).
7. **Concept-diagram and range numbers skip Intl.** concepts.ts:64/:69/:127/:131/:247/:254 print raw back-end numbers, "EUR" text and plain spaces. InputsPanel.tsx:29 prints "null to 500" when a bound is missing.
8. **Choice labels are raw keys.** InputsPanel.tsx:11 and ComparePanel.tsx:180 show the corner choices as "liftlid" and "cubbies", in the select and as Compare column titles. The `x`→`×` replace is also unanchored.
9. **Compare mini-views ignore a system theme flip.** ComparePanel.tsx:140: edges keep the old ink in dark mode when the theme is "system". ViewerPanel.tsx:170 already has the listener to copy.
10. **Compare 3D views can't be moved from the keyboard.** ComparePanel.tsx:93: the canvas isn't focusable and has no `listenToKeyEvents`, and the views don't offer Side (:238).
11. **Resize-handle focus looks the same as hover.** styles.css:156 / SidePanel.tsx:75. Give `:focus-visible` the 2px ink ring.
12. **Disabled buttons explain themselves only through `title`**, which keyboard users can't reach: BonsaiGroup.tsx:36/:45/:49, VariantsPanel.tsx:71, ToolPage.tsx:49. Use `aria-disabled` and visible or sr-only reason text.
13. **Too much or too little is announced.** InputsPanel.tsx:53 uses an assertive `role="alert"` on every invalid keystroke, and StatusBar.tsx:11 re-reads the check line on every rebuild. Meanwhile ComparePanel.tsx:173/:261 and VariantsPanel.tsx:87 errors aren't announced at all.
14. **Variants checkboxes have no label hit target.** VariantsPanel.tsx:91-92: a 13px box, and the visible "Current inputs" / "Decided design" text is dead. The version-count button's aria-label hides its visible "v3" (:105).
15. **ElementsPanel.** No message when the filter matches nothing (:43). Selected state isn't exposed to AT (:53). No virtualization for large model-only projects (:49).
16. **The Bonsai message runs off the toolbar and its timer races.** BonsaiGroup.tsx:54/styles.css:421 (nowrap overflow); BonsaiGroup.tsx:16 (an old timer clears a newer message).
17. **Number field keystrokes re-render the whole app** through the single store context (store.tsx:289). The drawing also does a read-after-write layout per wheel event (DrawingPanel.tsx:55). Both are fine now and will get slower as models grow.
18. **Smaller items.** Rail heading order (Rail.tsx:58), the Toolbar `role="toolbar"` without roving focus (Toolbar.tsx:78), "IFC" as a link name (Toolbar.tsx:127), the tooltip holding a button (HelpTip.tsx:37), the unlabelled workspace region (Workspace.tsx:92), plural forms (StatusBar.tsx:22, ChecksPanel.tsx:21), and the white iframe in dark mode (styles.css:351).

Low or not applicable here: theme-color meta, font preload, tap-highlight, touch-action, overscroll on the dev panel, `<img>` dimensions, `translate="no"`, URL deep-linking of selection and compare, and Title Case. The app consistently uses sentence case as house style ("Reset layout", "Save as variant…"). Following the rule would mean changing the style everywhere, so it's counted but not recommended.

Already right (unchanged from or improved since the last audit): global `:focus-visible` with every `all: unset` control restored, no `transition: all`, reduced motion handled globally (including the loading line), the menu-button pattern, theme radiogroup arrows, the skip link, the HelpModal dialog focus cycle, Intl number/currency/date in Properties, TableView, Inputs, Compare and Variants, tabular numbers, nbsp in Properties, "…" on every loading label, and Reset layout / Reset inputs with undo.

# Count per rule

Each count is the number of findings for that rule; "✓" pass lines are not counted. Total: 149 findings, of which 14 are outside the bundled rules.

| Rule (guideline section: rule) | Findings |
|---|---|
| Accessibility: semantic HTML | 13 |
| Content: empty states | 9 |
| Navigation & State: destructive | 7 |
| Accessibility: aria-live | 6 |
| Accessibility: keyboard | 6 |
| Copy: error fix | 6 |
| Locale: Intl numbers | 6 |
| Typography: curly quotes | 6 |
| Copy: Title Case | 5 |
| Content: truncate | 4 |
| Copy: specific labels | 4 |
| Touch: gesture alternatives | 4 |
| Accessibility: headings | 3 |
| Content: long content | 3 |
| Focus: sticky covers focus | 3 |
| Focus: visible focus | 3 |
| Forms: checkbox hit target | 3 |
| Hover: states increase contrast | 3 |
| Navigation & State: URL/state | 3 |
| Performance: virtualize | 3 |
| Typography: nbsp | 3 |
| Content: user-generated content | 2 |
| Copy: numerals/counts | 2 |
| Dark Mode: theming | 2 |
| Focus: outline-none | 2 |
| Forms: placeholders | 2 |
| Layout: overflow | 2 |
| Locale: translate=no | 2 |
| Performance: batch DOM | 2 |
| Accessibility: decorative aria-hidden | 1 |
| Accessibility: icon aria-label | 1 |
| Animation: transform/opacity only | 1 |
| Dark Mode: theme-color | 1 |
| Focus: focus-visible over focus | 1 |
| Focus: focused element visible | 1 |
| Forms: name/autocomplete | 1 |
| Forms: submit enabled | 1 |
| Images: dimensions | 1 |
| Locale: Intl dates | 1 |
| Performance: controlled inputs cheap | 1 |
| Performance: font preload | 1 |
| Touch: overscroll contain | 1 |
| Touch: tap-highlight | 1 |
| Touch: touch-action | 1 |
| Typography: tabular-nums | 1 |
| Outside rules: consistency | 3 |
| Outside rules: robustness | 3 |
| Outside rules: HTML validity | 2 |
| Outside rules: perf | 2 |
| Outside rules: text contrast (WCAG 1.4.3) | 2 |
| Outside rules: bug | 1 |
| Outside rules: feedback | 1 |
| **Total** | **149** |

Rules with 0 findings (checked, pass or not applicable): icon-only buttons missing aria-label; form controls missing label; `<div onClick>` for actions; images missing alt; heading anchors' scroll-margin-top; media captions/controls; never block paste; spellcheck on codes; errors inline with focus on first error (inline ✓); `autocomplete="off"` on non-auth fields (✓ everywhere); warn on unsaved navigation (values autosave to localStorage ✓); `transition: all`; `transform-origin`; SVG transform-box; interruptible animations; autoplay >5 s; muted loops under reduced motion; "..." vs "…"; loading states end with "…"; `text-wrap: balance` on headings; flex children `min-w-0`; lazy/priority images; preconnect; video vs GIF; links use `<a>` (✓ Rail); during-drag selection/inert (✓ SidePanel); safe-area insets; flex/grid over JS layout (✓, except the dockview/drawing math); `color-scheme` (✓); native `<select>` colours (✓); language detection; all hydration rules (client-only SPA); active voice; second person; `&` over "and"; `user-scalable=no`; `onPaste`.

# Niche shelving: built-in furniture for the stepped kitchen wall

Status: **design stage** (2026-12-03). Shelf board and standoff decided (3-Schichtplatte 19 mm, 50 mm standoff) and redrawn; the rest of the shelf geometry and the base are still open. The design was worked out in claude.ai web chats from 9 to 13 November 2026 and is carried over here. The front elevation is drawn in CADCraft as `drawings/niche_shelving_elevation.dwg`, with a PDF next to it. The niche width (2305) is checked; three wall dimensions are still read off photos, not measured.

## Sources (claude.ai artifacts, private to the account)

| Date | Artifact | What it holds |
| --- | --- | --- |
| 2026-11-13 | [Build model, step by step](https://claude.ai/artifact/TxfcD8kiGCtxcqX1RdJ7EF) | Rotatable 3D model in 13 assembly steps, board schedule, the open assumptions. **Latest numbers: this repo follows it.** |
| 2026-11-12 | [Niche Shelving Assembly](https://claude.ai/artifact/1NXr4iaeC5umq36Z8d6Nwc) | Earlier assembly model |
| 2026-11-11 | [Niche Shelving Build Plan](https://claude.ai/artifact/NEhboeJ6VJr2ny7cnAJTWb) (Doc) | What to measure, fixing into gypsum board over brick, material routes and costs, cut list, hardware, tools, a four-weekend build sequence |
| 2026-11-09 | [Ten Niche Schemes](https://claude.ai/artifact/KJ44dJhYR6bQCVaX7BfFve), [Shelf End Conditions](https://claude.ai/artifact/8TiWMBcMjoihA9ZjmVAXKD) | The options that led to the chosen scheme and to the 100 mm standoff |

The repo keeps only a summary. The cut list, prices and build sequence stay in the build plan doc.

## The wall (as drawn; mm, left to right)

| Zone | Width | Wall face depth | Notes |
| --- | --- | --- | --- |
| Main wall | continues left | 0 | |
| Step | 800 | −150 | The tray bay sits here |
| Niche | 2305 | −400 | Checked (2026-12-03). Gypsum board over brick; both side reveals stand 250 from the back wall |
| Return | 150 | −150 | **To measure** |
| Window wall | perpendicular | | Full-height recess 1200 wide × 350 deep, sill 880, head 2500, radiator in the pocket below |

The ceiling is at 3000.

## The furniture (13 Nov design)

| Element | Size (mm) | Position | Notes |
| --- | --- | --- | --- |
| Tray bay | 800 wide × 150 deep, 850 high | In the step | Open above the front panel, for trays standing on edge |
| Corner tower | 400 wide × 400 deep, 850 high | First 400 of the niche | Shelf top at 639. The deep bin below is reached over the front panel |
| Front panel J | 1200 × 450 | Across the bay and the tower | One piece, no joint at the bay–tower division |
| Counter | 1200 × 150, plus a 400 × 250 corner infill | Top at **869** | Two pieces; the joint is hidden inside the tower |
| Bench | 1805 long × 400 deep, seat at 450 | Rest of the niche, to 100 before the right reveal | Three lift-up lids, 601 each, with soft-close stays (required: there's a small child) |
| Back blade S | 1805 × 489 | From 380 to **869** | Its top edge lines up with the counter: one line across the whole 3005 |
| Shelves 2–4 | 2205 × 250 × 19 each (240 deep proposed) | Undersides at 1650 / 2080 / 2510 | **Changed 2026-12-03:** 3-Schichtplatte 19 mm, 50 standoff from each reveal (was 100 and 2105 long) |
| Brackets | 18 steel L, 225 arm, 4–5 mm | 6 per shelf, legs up | **Changed 2026-12-03:** 100 in from each shelf end, then 401 centres (was 150 in, 361 centres) |
| Panel | 700 × 700 | Top at 1650 | Loose item, not part of the build |

The board is 19 mm. The base stands straight on the floor, as drawn; a recessed plinth is still open. The table (1200 × 800, pushed up to the bench) and the chairs are loose.

Two lines carry the design and must be exact: the 450 line (the fronts of the bay, the tower and the bench in one plane) and the 869 line (the counter and the back blade level across 3 m).

## Shelves: structure and board (2026-11-29, decided in part 2026-12-03)

Worked out in a Claude Code session after the carry-over.

**Decided (2026-12-03):** board 3-Schichtplatte 19 mm; standoff 50 from each reveal, so the shelves are 2205 long (the niche width, 2305, was checked); 6 brackets per shelf at about 400 centres. The elevation is redrawn to match.

**Still proposed:** 240 deep with a 10 mm wall gap (the elevation doesn't show depth, so it's unaffected).

### Proposed changes to the 13 Nov design

| Item | 13 Nov design | Proposal |
| --- | --- | --- |
| Standoff from each reveal | 100 | **50, decided 2026-12-03**. Structurally it changes nothing; visually 50 reads more like a shadow gap than a deliberate bare-wall slot |
| Shelf length | 2105 | **2205** (2305 − 2 × 50), decided 2026-12-03; the niche width is checked |
| Shelf depth | 250 against the wall | 240, with a 10 mm gap to the wall: the wall isn't flat, and a constant gap hides that better than a shelf pressed against it. The front stays flush with the reveals |
| Brackets | 6 per shelf | 6 per shelf, 401 centres, 100 overhang at each end (drawn 2026-12-03) |

### Sag check

Continuous beam on 6, 5 or 4 brackets, shelf 2205 long, 250 deep, 19 mm. Books at 40 kg/m counted as permanent load (in brackets: heavy items at 60 kg/m). Sag after creep: δ = 0.0069 · w · L⁴ / (E · I) × (1 + k_def). E in N/mm² and k_def: birch ply 8000 / 0.8, MDF 3000 / 2.25, chipboard 2000 / 2.25, solid oak 11000 / 0.6. A shelf starts to look bent at about 1/600 of the bracket spacing: about 0.7 mm at 400, 0.8 mm at 500.

| Board, 19 mm | 6 brackets (~400) | 5 brackets (~500) | 4 brackets (~670) |
| --- | --- | --- | --- |
| Solid oak, edge-glued | 0.1 mm | 0.2 (0.3) | 0.6 (0.9) |
| Birch plywood, grain along the length | 0.1 | 0.3 (0.4) | 0.9 (1.3) |
| Oak veneer on MDF | 0.6 (0.8) | 1.4 (2.1) | 4.5 (6.5) |
| Oak veneer on chipboard | 0.9 (1.3) | 2.1 (3.1) | 6.6 (9.7) |

1. With 6 brackets any of these boards works at 19 mm. With 5, veneer on MDF or chipboard needs 25 mm. With 4, only plywood or solid wood.
2. Load per bracket: 15–22 kg with 6 brackets.
3. The real risks at 2.2 m aren't bending:
   - brackets tipping: use stiff 4–5 mm steel, with anchors into the brick behind the gypsum board;
   - the board bowing: solid wood moves with humidity;
   - wall flatness: line each row up with a straightedge and shim behind the brackets.

### Board options at the local Baumarkt (Toom)

| Board | What it is | Verdict |
| --- | --- | --- |
| **3-Schichtplatte 19 mm**, 2500 × 1250 | Three-layer solid wood panel: faces along the length, core across. About 95 % of solid wood's stiffness; sag on 6 brackets about 0.1 mm | **Chosen (2026-12-03).** Stays flat, can be cut anywhere, matches the 19 mm base; the edge shows three bands and looks fine untreated |
| Leimholzplatte 27 mm, 2500 × 1210 | Edge-glued solid panel, one layer, strips (lamellae) 40–100 mm wide | Strong (about 3× the stiffness of 19 mm), but reads as a chunky plank, and a 240 strip ripped from a wide panel can bow or cup |
| Multiplex Birke 18 mm | Birch plywood | Flattest and stiffest, fine striped edge; not every Baumarkt stocks 2500 lengths (try OBI, Hornbach) |
| Leimholz Buche / Eiche 18–20 mm | Beech or oak edge-glued panel | Hardwood look, harder surface, dearer; same bowing caveat |
| Spanplatte, MDF, OSB | Chipboard, fibreboard, strand board | Avoid: they creep under books and need edge banding |

Notes for buying and cutting:

1. **Label:** at a Baumarkt both panels are usually Fichte (spruce), sometimes Kiefer (pine): pale, soft, knotty, and oil turns it honey-coloured. It won't read as oak. Check that the face grain runs along the 2500 side, and the grade (A/B: one good face, put it up).
2. **Cut list:** one sheet, ripped by the store's cutting service (Zuschnitt) along the 2500 length into 3 shelves plus a spare. Cut to 2205 (the niche width is checked); trimming on site from 2500 is the fallback if the store can't cross-cut.
3. **Ripping Leimholz to 240:**
   - A narrow glued-in sliver isn't a structural problem: the glue joint is stronger than the wood.
   - The risks are looks, a thin sliver (under about 10 mm) splitting near screws, and a slight bow.
   - Cut on the glue lines and let the depth vary by about ±5 mm (adjust the wall gap to match), or turn any sliver to the back.
   - Prefer DL (*durchgehende Lamellen*, full-length strips) over KG (*keilgezinkt*, finger-jointed, with a zig-zag joint every 50–100 cm).
   - A 1210 panel gives 4 × 240.
4. **Edges without lipping tools:** sand to 180 grit, break the corners with the sanding block, oil. For a different edge later: iron-on edge strip (Umleimer zum Aufbügeln), a household iron and an edge trimmer. The build plan's 40 mm front lipping would also stiffen the front and hide the brackets.
5. **Fixing:** screw the shelves to the bracket arms from below. Leimholz needs oversized or slotted holes so it can move front to back; a 3-Schichtplatte takes normal holes.

## Where the sources disagree

The build plan doc (11 Nov) predates the model (13 Nov) and differs in two places:

- **Top line:** the doc has the counter and blade at **880**, with a 500 mm blade from 380 to 880. The model has **869** (a 489 blade). The elevation follows the model, so the doc's cut list needs updating before ordering.
- **Material:** the doc recommends 19 mm oak-veneered board (≈ €1,000 in materials, ≈ €1,270 all in). The model's subtitle says 18 mm birch plywood, but its geometry uses 19 mm.

## Elevation drawing

`drawings/niche_shelving_elevation.dwg` is git-ignored like all drawings. It was drawn over the CADCraft MCP on 2026-11-29.

- **Scale and origin:** mm at 1:1, for printing at 1:20. x = 0 is on the main wall, 300 left of the step. The base run starts at the step (x = 300), and the window wall starts at x = 3555.
- **Layers:**
  - `A-WALL`: walls, with the window wall cut in section through the window;
  - `N-FURN`: the build;
  - `N-DETAIL`: the brackets;
  - `N-LOOSE`: the panel and the radiator;
  - `DIM`: dimensions, in style `MM-1-20`;
  - `TEXT`.
- **Dimensions:**
  - the run (800 · 400 · 1805 · 100 · 150, and 3005 overall);
  - the shelf length and standoffs (50 · 2205 · 50; redrawn 2026-12-03, brackets at 401 centres);
  - the heights 450 / 869 / 1650 / 2080 / 2510 / 3000, both chained and from the floor.

## Relation to the sample apartment plan

The CADCraft plan (`projects/sample-apartment/drawings/sample_apartment.dwg`) shows the kitchen's north wall as one straight line, with no step and no niche. It also has a line (`56D`) that the sample apartment's `build.py` reads as a 600 mm counter. Either the plan predates the niche design or that line means something else. Until that's settled, the IFC model's kitchen counter doesn't represent this furniture. This is open item 6 in [sample-apartment](../sample-apartment/README.md).

## Open items

1. **Measure:**
   - the return (drawn 150; below 100 the standoff detail fails);
   - the window reveal (350) and the sill (880);
   - the ceiling (3000);
   - the cavity behind the gypsum board, with a 6 mm test hole (it sets the anchor length).
2. **Plinth:** straight to the floor (drawn) or recessed. A plinth shortens every side and front panel and adds rails, so decide before ordering.
3. **Top line:** confirm 869 and update the build plan's cut list (which still uses 880). Or go back to 880 and update the drawing.
4. **Material:** oak veneer, as the doc recommends, or birch ply, as the model's subtitle says. The shelves are 19 mm 3-Schichtplatte (decided 2026-12-03); the base material may differ.
5. **Shelf depth:** confirm 240 deep with a 10 mm wall gap (standoff, length, board and brackets are decided and drawn, 2026-12-03).
6. **Plan and model:** draw the step and the niche in the CADCraft plan, then model this furniture in the IFC as `IfcFurniture`, replacing the 600 mm counter.

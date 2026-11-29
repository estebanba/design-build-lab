# Niche shelving: built-in furniture for the stepped kitchen wall

Status: **design stage** (2026-11-29). The design was worked out in claude.ai web chats from 9 to 13 November 2026 and is carried over here. The front elevation is drawn in CADCraft as `drawings/niche_shelving_elevation.dwg`, with a PDF next to it. Four wall dimensions are still read off photos, not measured.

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
| Niche | 2305 | −400 | Gypsum board over brick; both side reveals stand 250 from the back wall |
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
| Shelves 2–4 | 2105 × 250 × 19 each | Undersides at 1650 / 2080 / 2510 | 100 standoff from each reveal, so the bare-wall slots at the ends read as deliberate |
| Brackets | 18 steel L, 225 arm, 4–5 mm | 6 per shelf, legs up | 150 in from each standoff, then 361 centres |
| Panel | 700 × 700 | Top at 1650 | Loose item, not part of the build |

The board is 19 mm. The base stands straight on the floor, as drawn; a recessed plinth is still open. The table (1200 × 800, pushed up to the bench) and the chairs are loose.

Two lines carry the design and must be exact: the 450 line (the fronts of the bay, the tower and the bench in one plane) and the 869 line (the counter and the back blade level across 3 m).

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
  - the shelf length and standoffs (100 · 2105 · 100);
  - the heights 450 / 869 / 1650 / 2080 / 2510 / 3000, both chained and from the floor.

## Relation to the sample apartment plan

The CADCraft plan (`projects/sample-apartment/drawings/sample_apartment.dwg`) shows the kitchen's north wall as one straight line, with no step and no niche. It also has a line (`56D`) that the sample apartment's `build.py` reads as a 600 mm counter. Either the plan predates the niche design or that line means something else. Until that's settled, the IFC model's kitchen counter doesn't represent this furniture. This is open item 6 in [sample-apartment](../sample-apartment/README.md).

## Open items

1. **Measure:**
   - the niche width at 1650, 2080 and 2510 (the narrowest sets the shelf and bench lengths);
   - the return (drawn 150; below 100 the standoff detail fails);
   - the window reveal (350) and the sill (880);
   - the ceiling (3000);
   - the cavity behind the gypsum board, with a 6 mm test hole (it sets the anchor length).
2. **Plinth:** straight to the floor (drawn) or recessed. A plinth shortens every side and front panel and adds rails, so decide before ordering.
3. **Top line:** confirm 869 and update the build plan's cut list (which still uses 880). Or go back to 880 and update the drawing.
4. **Material:** oak veneer, as the doc recommends, or birch ply, as the model's subtitle says.
5. **Plan and model:** draw the step and the niche in the CADCraft plan, then model this furniture in the IFC as `IfcFurniture`, replacing the 600 mm counter.

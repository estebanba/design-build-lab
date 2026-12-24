# design-build-lab

A lab for design, openBIM, CAD and 3D, LLMs and MCP, applied to construction and DIY projects. Plans are drawn in [CADCraft](https://github.com/storytold/cadcraft), models are generated as IFC with [IfcOpenShell](https://ifcopenshell.org/) and viewed and edited in Blender with [Bonsai](https://bonsaibim.org/), and Claude drives the tools over MCP. It's a sandbox, and also the place to run real projects, experimentally.

## Projects

| Project | Status | What it is |
| --- | --- | --- |
| [casa-ato](projects/casa-ato/README.md) | Built | Casa ATO (IR arquitectura, 2016–2020) rebuilt as IFC from photos, with a schematic MEP. Dimensions are estimates; the MEP is a proposal |
| [sample-apartment](projects/sample-apartment/README.md) | First model | The CADCraft → Blender interior workflow: a plan read live over MCP and built as IFC. The round trip is untested |
| [kitchen-niche](projects/kitchen-niche/README.md) | Design stage | Kitchen niche (DIY): shelves (decided) and bench with the corner (proposal: five corner options, bench on a timber frame with working lids), with the wall as context. The design is the IFC, edited in Bonsai and tracked in git; `analyse.py` reads it for cut lists, shopping lists with German products and prices, and checks (seeded by a script until 2026-12-24). Corner option, base board, plinth and some wall dimensions still open |
| [fzk-haus-edits](projects/fzk-haus-edits/README.md) | Done | First Bonsai-over-MCP test on the KIT FZK-Haus: compare, edit a value, barrel roof. Made interactively, so not reproducible |

The projects open in **[workbench](apps/workbench/README.md)**, the lab's app: a 3D viewer for every project's IFC, with tables, checks and a summary read from the model by the project's analysis (the kitchen niche), all linked by the elements' GlobalIds; parametric projects (inputs form, drag in the views, saved variants compared side by side) are supported, though none is one at the moment. Every model's drawings are Bonsai's: plans and sections set up in the IFC and made by Bonsai, shown linked in the app. Local only: `cd apps/workbench && ./dev.sh`.

Each project's README ends with its open items. The lab-wide docs are in [docs/](docs/00_OVERVIEW.md): overview, decisions, setup, conventions, milestone, working preferences.

## Layout

```
projects/    real work, one folder each: README (the doc), build.py, drawings/, models/
sandbox/     experiments: notebooks/, data/, models/
src/lab/     shared Python tooling: CADCraft and Blender MCP clients, IFC helpers, Blender scripts, furniture, workbench bridge
apps/        Node apps (Vite + Express, TypeScript): workbench
scripts/     repo maintenance
docs/        lab-wide docs
reference/   outside material, git-ignored (e.g. the FZK-Haus sample)
local/       files with real names, git-ignored
```

Models and drawings (IFC, Blender, DWG/DXF) are git-ignored by file type and exist only locally, next to their project.

## Quick start

Requires [uv](https://docs.astral.sh/uv/) and Python 3.12.

```bash
uv sync                                                  # venv + the lab package
uv run nbstripout --install --attributes .gitattributes  # once per clone
uv run python projects/casa-ato/build.py                 # generate a model
uv run python -m lab.ifc check projects/casa-ato/models/casa-ato.ifc
```

The sandbox notebooks and `fzk-haus-edits` need the FZK-Haus sample in `reference/fzk-haus/AC20-FZK-Haus.ifc`, from the [KIT IFC examples](https://www.ifcwiki.org/index.php?title=KIT_IFC_Examples).

Blender MCP and CADCraft MCP setup, with versions and security notes: [docs/02_SETUP.md](docs/02_SETUP.md).

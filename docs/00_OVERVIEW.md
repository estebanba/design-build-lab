# Design-build lab: overview

Stand: 2026-12-18. A lab for design, openBIM, CAD and 3D, LLMs and MCP, applied to construction and DIY projects. It is a sandbox and also the place to run real projects, experimentally: plans drawn in CADCraft, models generated as IFC with IfcOpenShell, viewed and edited in Blender/Bonsai, with Claude driving the tools over MCP.

## 1. Reading order

| File | What it holds | Binding? |
| --- | --- | --- |
| `00_OVERVIEW.md` | This map: what's where, the projects, outside material | Reference |
| [01_DECISIONS.md](01_DECISIONS.md) | Confirmed lab-wide decisions | Yes, the source of truth |
| [02_SETUP.md](02_SETUP.md) | Environment, commands, Blender and CADCraft MCP, gotchas | Yes for the security settings |
| [03_CONVENTIONS.md](03_CONVENTIONS.md) | Where things go, the project template, models, notebooks, apps | Yes |
| [04_MILESTONE.md](04_MILESTONE.md) | Last session state and next steps | Working list, read first when continuing |
| [05_WORKING_PREFERENCES.md](05_WORKING_PREFERENCES.md) | How Claude should work here | Yes |

Each project's own doc is its `projects/<name>/README.md`.

## 2. The repository

```
CLAUDE.md          rules for Claude, pointers to these docs
docs/              lab-wide docs (this folder)
projects/          real work, one folder each
sandbox/           experiments: notebooks/, data/, models/, bench-rig/ (rules in Blender, analysis from the IFC)
src/lab/           shared Python tooling (CADCraft and Blender MCP clients, IFC helpers, Blender scripts, furniture, workbench bridge)
apps/              Node apps (Vite + Express, TypeScript): workbench, the lab's one app
scripts/           repo maintenance (check_notebooks.py)
reference/         outside material (git-ignored)
local/             files with real names or addresses (git-ignored)
.mcp.json          MCP servers: blender, cadcraft
```

## 3. Projects

| Project | Status | What it is |
| --- | --- | --- |
| [casa-ato](../projects/casa-ato/README.md) | Built (2026-11-10); stable GlobalIds (2026-12-23) | Casa ATO (IR arquitectura) rebuilt as IFC from photos, with a schematic MEP of 15 systems |
| [sample-apartment](../projects/sample-apartment/README.md) | First model (2026-11-10) | The CADCraft → Blender interior workflow: an apartment plan read live over MCP and built as IFC |
| [kitchen-niche](../projects/kitchen-niche/README.md) | Design stage (2026-12-24: Bonsai-first) | Kitchen niche (DIY), carried over from claude.ai web chats (folder `niche-shelving` until 2026-12-19). The design is `models/kitchen-niche.ifc`, edited in Bonsai and tracked; `analyse.py` reads it (cut lists, shopping, checks); `seed/build.py` made the first version. Two sub-projects: shelves (decided) and bench and corner (proposal: five corner options, the bench on a timber frame with working lids), with the wall as context |
| [fzk-haus-edits](../projects/fzk-haus-edits/README.md) | Done (2026-11-09) | First Bonsai-over-MCP test on FZK-Haus: compare, edit, barrel roof |

App (`apps/`):

| App | Status | What it is |
| --- | --- | --- |
| [workbench](../apps/workbench/README.md) | Working; restructured into modules after the review of 2026-12-21 (all of it done 2026-12-22) | The lab's one app: every project's IFC in a 3D viewer with Bonsai's drawings, and an analysis read from the model (kitchen niche, bench rig): tables, checks, summary, all linked by GlobalId; parametric projects (inputs, dragging in the views, saved variants, Compare) supported, none at the moment. Local only |

Sandbox notebooks (`sandbox/notebooks/`):

| Notebook | Topic |
| --- | --- |
| `01-hello-world` | Loading a model and basic queries; writes `empty_model.ifc`, `model_with_wall.ifc`, `new.ifc` into `sandbox/models/` |
| `02-code-examples` | Iterating over every entity (don't keep its outputs) |
| `03-ifc-pandas` | IFC data into pandas DataFrames |
| `04-ifccsv` | Exporting elements with `ifccsv` (writes `data/ifccsv_example.csv`) |
| `05-ifccsv-structured` | Structured wall export (writes `data/walls_structured.{csv,xlsx}`) |

## 4. Outside material (`reference/`)

| Path | Source |
| --- | --- |
| `reference/fzk-haus/AC20-FZK-Haus.ifc` | KIT FZK-Haus sample (IFC4, ArchiCAD export), from the [KIT IFC examples](https://www.ifcwiki.org/index.php?title=KIT_IFC_Examples). Used by the sandbox notebooks and `fzk-haus-edits` |

`local/` holds the sample apartment's real files (see `local/SENSITIVE_NOTES.md`). Neither folder is in git: back them up and copy them by hand to another machine.

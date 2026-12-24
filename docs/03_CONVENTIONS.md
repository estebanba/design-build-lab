# Conventions

Stand: 2026-12-18. Where things go, how a project is documented, and how models and apps are built. The confirmed rules behind it are in [01_DECISIONS.md](01_DECISIONS.md).

## 1. Where things go

| Folder | What goes there | In git? |
| --- | --- | --- |
| `projects/<name>/` | Real work, one folder per project: its README (the doc), scripts, notebooks, `drawings/`, `models/` | Text yes; drawings and models no (ignored by type), except a Bonsai-first project's model, named in `.gitignore` (A6) |
| `sandbox/` | Experiments and learning: `notebooks/`, their `data/` exports and `models/` | Yes, except models |
| `src/lab/` | Python tooling shared by projects (installed by `uv sync`, imported as `lab`) | Yes |
| `src/lab/blender/` | Scripts that run inside Blender, with Bonsai's IfcOpenShell | Yes |
| `tests/` | Tests of `src/lab` (pytest, `uv run pytest tests`): small models made in the test, no model files | Yes |
| `src/lab/furniture/` | Furniture from one script: parts and German products in; cut list, cutting plan, shopping list, checks and IFC out. Workflow: `.claude/skills/furniture/SKILL.md` | Yes |
| `apps/<name>/` | Node apps: Vite front end, Express back end, TypeScript | Yes, except `node_modules`, `dist`, `.env` |
| `scripts/` | Repo maintenance only (notebook check, `sync_ignored.sh`, later `dev.sh`). Project scripts live in the project | Yes |
| `docs/` | Lab-wide docs, numbered | Yes |
| `reference/` | Outside material: sample models (FZK-Haus), standards, vendor docs, PDFs | No, copied by hand |
| `local/` | Files with real names or addresses, private notes | No, copied by hand |

Rules of thumb:

1. **Sandbox or project?** A project has a goal outside the repo (something to build, design or decide). Everything else is sandbox. When a sandbox experiment turns into real work, move it into a new project with `git mv`.
2. **Used by two projects → `src/lab`.** Copy-paste between projects is the signal to move a helper into the package.
3. **Inputs from outside go to `reference/`,** with a line in [00_OVERVIEW.md](00_OVERVIEW.md) section 3 saying where they came from.
4. **Files with real names** stay in `local/<project>/` under their real name; the project folder links to them with a relative symlink under its neutral name (`ln -s ../../../local/<project>/<real> drawings/<neutral>`). Anything generated from them must take its names from the link, not from metadata inside the file (a DWG stores its own title). Some programs replace a link with a file on save (ifcopenshell's `write` does): generate such outputs in the project folder, and if an editor turns a link into a file, move the file back into `local/` and recreate the link.
5. **Names:** folders in kebab-case (`kitchen-niche`), Python modules in snake_case, a Bonsai-first project's model is `models/<name>.ifc` and its analysis `analyse.py`; a generator is `build.py` (a seed: `seed/build.py`); the doc is `README.md`. Sandbox notebooks are numbered `NN-topic.ipynb`; drafts get the next free number, not `XX`.

## 2. A project folder

```
projects/<name>/
  README.md        the doc (template below)
  analyse.py       reads models/<name>.ifc: cut lists, shopping, checks (a Bonsai-first project, B1)
  build.py         generates models/<name>.ifc (a script-built project; a seed goes in seed/ and writes seed/out/)
  variants/        saved input sets from the workbench, versioned JSON (tracked)
  *.py, *.ipynb    other scripts and checks of this project
  drawings/        DWG/DXF and their PDF/PNG renders (ignored)
  models/          IFC, .blend (ignored; a Bonsai-first project's <name>.ifc is tracked); drawings/ in it: Bonsai's SVGs (ignored)
```

Scripts find their files relative to themselves (`Path(__file__).parent / "models"`) and run from the repo root: `uv run python projects/<name>/build.py`. Notebooks run with their own folder as working directory.

README template, the same headings in every project:

```markdown
# <Name>: <one line on what it is>

Status: **<stage>** (<date>). What exists, where, what's estimated.

    commands to rebuild and check

## <The design / the model / the sources>   as many sections as needed
## Checks (<date>)                          what was verified and how
## Known limits                             what the model or design does not cover
## Open items                               numbered; decisions waiting, things to measure
```

When the work changes: update the project's README, the project's line in the root README's index, and [04_MILESTONE.md](04_MILESTONE.md).

## 3. Models

1. A script generates the model (decision B1). Estimated dimensions are named constants at the top of the script, and derived values are computed from them.
2. Check every build and every save from Bonsai: `uv run python -m lab.ifc check projects/<name>/models/<name>.ifc` (decision B2).
3. IFC is right-handed. A project may measure in a handier frame (the kitchen niche: x along the wall, y out of the wall into the room, z up, which is left-handed), but the writer must turn it into a right-handed one, or every viewer shows the model mirrored (`lab.furniture.ifc` writes y negated). Check a new model in a front view against its drawing.
4. GlobalIds come from stable keys with `lab.ifc.stable_guid(namespace, key)` (UUID5), so a rebuild keeps them and edits made against an earlier build can be matched. Each project has its own namespace UUID.
5. A project pset `<Project>_Provenance` records the sources, the method and what is estimated.
6. IfcOpenShell API submodules must be imported explicitly (`import ifcopenshell.api.root`, etc.).

## 4. Notebooks

1. Outputs are stripped on commit (`nbstripout`, registered once per clone, see [02_SETUP.md](02_SETUP.md)).
2. `uv run python scripts/check_notebooks.py sandbox/notebooks/*.ipynb projects/*/*.ipynb` runs them all; it doesn't change the notebooks but they may rewrite their exports. The `data/` CSVs are deterministic, so diff them after dependency upgrades (the xlsx files carry a timestamp: restore them).
3. `02-code-examples` iterates over every entity: don't keep its outputs (they made the file 13.8 MB).

## 5. Apps (Node)

The layout follows Schotter's app (`~/GitHub/cwh/schotter/app`): a TypeScript Express back end and a Vite + React + TypeScript front end that talks only to it. Schotter is employer work: take ideas, copy no code or content. The look is the Locus portfolio's (decision D2). The lab's app is [apps/workbench](../apps/workbench/README.md) (decision D1).

```
apps/<name>/
  README.md          what it is, ports, how to run
  SPEC.md            screens, rules, API, status, change log; updated in the same commit as every change
  dev.sh             starts back and front together, ./dev.sh stop (macOS, lsof)
  <name>-back/       Express + TypeScript: src/server.ts, routes, small modules; tsx watch for dev
  <name>-front/      Vite + React + TypeScript; vite.config.ts proxies /api to the back end, strictPort
```

1. Ports are fixed per app and listed in [apps/README.md](../apps/README.md), so apps never collide with each other or with other local projects.
2. Secrets only in `apps/<name>/.env` (ignored); commit an `.env.example`.
3. Code is English. The back end calls Python tooling (`uv run python -m lab...`) instead of reimplementing IFC work in TypeScript (decision D4).
5. A project becomes parametric in the workbench by defining `WORKBENCH` and `workbench(values, out_dir)` in its `build.py`; the decided design stays the defaults, and running `build.py` by hand still writes the project's own outputs ([apps/workbench/README.md](../apps/workbench/README.md)).
4. Deployment, when an app leaves localhost, follows the `coolify-app` pipeline (Dockerfile, GHCR image, Coolify).

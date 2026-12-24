# Design-build lab

A lab for design, openBIM, CAD and 3D, LLMs and MCP, applied to construction and DIY projects: a sandbox, and the place to run real projects experimentally. Python (uv, IfcOpenShell) now; Node apps (Vite + Express, TypeScript) later.

Read `docs/00_OVERVIEW.md` first (map, reading order, projects), then `docs/01_DECISIONS.md` (source of truth). Follow `docs/05_WORKING_PREFERENCES.md`. Setup, commands and MCP gotchas: `docs/02_SETUP.md`. Where things go: `docs/03_CONVENTIONS.md`.

## Rules

1. **Public repo.** No addresses, districts or other identifying details of real places or people in tracked files, commits or branch names. Real names live only in git-ignored `local/` (decisions A3, A4).
2. **No Claude co-author or attribution** in commits or PRs (A5). Ask before committing or pushing.
3. **No models or drawings in git**, except a Bonsai-first project's model, named in `.gitignore` (A6). Everything else is ignored by file type and lives next to its project.
4. **The design lives in Bonsai**; project code reads the model (`analyse.py`), and a seed script never overwrites it (B1). Run `uv run python -m lab.ifc check <model.ifc>` after every build or save: 0 issues, everything triangulates (B2).
5. **Blender MCP:** telemetry stays off, localhost only, external integrations off. Don't call `generate_3d`, `search_assets` or `import_asset` without asking. Versions stay pinned (C1 to C4).
6. **Where things go:** real work in `projects/<name>/` (its `README.md` is its doc), experiments in `sandbox/`, shared Python in `src/lab/`, Node apps in `apps/`, outside material in `reference/`. A helper used by two projects moves into `src/lab`.
7. **Docs:** each project README has Status, the design or model, Checks (dated), Known limits and numbered Open items. Write down what's estimated or proposed, not only what was built. When work changes, update the project README, its line in `docs/00_OVERVIEW.md` and the root README, and `docs/04_MILESTONE.md`.
8. Only confirmed decisions go into `docs/01_DECISIONS.md`.
9. Code run through Blender MCP uses **Bonsai's** IfcOpenShell (0.9.1a), not the venv's (0.9.0).

## Session start and end

When the user says "continue" or similar: read `docs/04_MILESTONE.md` first, report the next step in one or two lines, and continue from there. At the end of each session, update that file.

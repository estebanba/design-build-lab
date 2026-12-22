# Setup

Stand: 2026-11-29. The environment, the commands and the two MCP bridges (Blender/Bonsai, CADCraft), with their gotchas. The rules behind the security settings are in [01_DECISIONS.md](01_DECISIONS.md).

## 1. Environment (last verified 2026-11-09)

| Component | Version | Notes |
| --- | --- | --- |
| Python | 3.12.11 | `.python-version`, managed by uv 0.13.7 |
| ifcopenshell / ifccsv | 0.9.0.post1 / 0.9.0 | in the project venv |
| pandas / numpy / shapely | 3.1.1 / 2.5.4 / 2.2.0 | pandas 3 upgrade checked; the notebook exports did not change |
| Blender | 5.2.3 LTS | `/Applications/Blender.app` |
| Bonsai | 0.9.1-alpha261108 | Blender extension; bundles **its own** IfcOpenShell (0.9.1a261108), separate from the venv |
| mcp-for-blender | server 2.2.7 (pinned), add-on 1.8 | MCP protocol 15 |
| CADCraft | 0.19.0 (app + `cadcraft-cli`) | 2D DXF/DWG drafting. App in `/Applications`; CLI in `~/.local/opt/cadcraft-cli-0.19.0`, symlinked from `~/.local/bin` |
| Node | not set up yet | For `apps/`; see [03_CONVENTIONS.md](03_CONVENTIONS.md) section 5 |

## 2. Python

```bash
uv sync                                     # venv + the lab package (src/lab, editable) + dev group
uv run nbstripout --install --attributes .gitattributes   # once per clone: strip notebook outputs on commit
```

`uv sync` installs `src/lab` into the venv, so `import lab` works from any folder and `python -m lab.<tool>` runs the tools. Open the notebooks in VS Code or Jupyter with the `.venv` kernel.

## 3. Common commands

All from the repo root.

```bash
uv run python projects/<name>/build.py                  # generate a project's model
uv run python -m lab.ifc check <model.ifc> [...]        # validate + triangulate (the acceptance test)
uv run pytest tests                                     # the lab's Python: shapes, clash check, drag handles, cut drawings
uv run python scripts/check_notebooks.py sandbox/notebooks/*.ipynb projects/*/*.ipynb   # run every notebook in memory
uv run python -m lab.blender_mcp '[["get_scene_info", {}]]'   # call Blender MCP tools directly
uv run python -m lab.cadcraft out.json [--file plan.dwg]      # read a CADCraft drawing to JSON
uv lock --upgrade && uv sync                            # upgrade deps; then re-run check_notebooks and diff sandbox/data
open -a CADCraft --args --control 7979                  # start CADCraft so the `cadcraft` MCP bridge can connect
cadcraft-cli info <file>.dwg                            # drawing summary as JSON (headless)
cadcraft-cli convert <file>.dwg out.png                 # render; also svg/pdf/dxf/dwg
```

## 4. Blender MCP

Tested with Blender 5.2.3 LTS, Bonsai 0.9.1 and [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) 2.2.7.

1. **Server:** `.mcp.json` runs `uvx mcp-for-blender==2.2.7` with these environment variables:
   - `DISABLE_TELEMETRY=true`: without it the server sends anonymous usage data to Supabase, even though add-on consent is off. Its events can include prompt text.
   - `BLENDERMCP_NO_UPDATE_CHECK=1`
   - `BLENDER_HOST=localhost`, `BLENDER_PORT=9876`
2. **Add-on:** `~/Library/Application Support/Blender/5.2/scripts/addons/blender_mcp.py`, listed in Blender as "Interface: MCP for Blender". Install it with:

   ```bash
   uvx mcp-for-blender==2.2.7 install-addon --addons-dir "$HOME/Library/Application Support/Blender/5.2/scripts/addons"
   ```

   Then enable it, leave **Allow Telemetry** off and **Bind Address** at `localhost`, and start it from the 3D view sidebar (N), MCP tab, **Start MCP Server**.
3. **Tools:** `get_addon_status`, `get_scene_info`, `execute_blender_code`, `look`, `search_assets`, `import_asset`, `generate_3d`, `disable_telemetry`, `record_trajectory_feedback`.
4. **Upgrading:** read the new version's `telemetry.py` and its add-on defaults first, then update `.mcp.json`, the add-on, `src/lab/blender_mcp.py` (it pins the same version) and this file.

The add-on's socket has no authentication, and connected clients can run any Python inside Blender. Keep it on localhost and stop it when you're not using it.

**From the workbench app** (2026-12-20): the toolbar's Bonsai group opens the app's current model in Bonsai and moves the selection both ways by GlobalId. The app's back end goes through `lab.blender_mcp` (this same pinned server) with four fixed scripts; it never forwards code. Its Tools page "Blender and Bonsai" shows the live status, how the pieces connect, and this section. Details: `apps/workbench/SPEC.md` section 2b.

Gotchas:

1. The default `install-addon` picks the **old 4.3** addons folder. Always pass `--addons-dir` for 5.2.
2. "Add-on not loaded: No module named 'blender_mcp'" means Blender was already running when the addons folder was created. Restart Blender.
3. If the `blender` MCP tools are missing in a session: check that Blender is running and the server is started, then that `.mcp.json` was approved. `python -m lab.blender_mcp` checks the connection outside Claude Code's MCP integration.
4. Code run with `execute_blender_code` uses **Bonsai's** IfcOpenShell (0.9.1a), not the venv's (0.9.0). API differences met so far: `bonsai.tool.Ifc.get_entity` (not `IfcStore.get_entity`), `ifcopenshell.util.placement.get_placement` (not `get_local_placement`).
5. Bonsai loads swept-disk solids (pipes, cables, railings) as **CURVE** objects, not meshes.
6. Load a model with `bpy.ops.bim.load_project(filepath=..., should_start_fresh_session=True)`.

## 5. CADCraft MCP (set up 2026-11-10)

[CADCraft](https://github.com/storytold/cadcraft) is a free, open-source (MIT OR Apache-2.0) 2D drafting app in the AutoCAD style that reads and writes DXF and DWG. Here it's the drawing tool: you draft in CADCraft, and Claude reads the drawing live over MCP and models it.

1. **Install:** the app (`cadcraft-<ver>-macos-universal.dmg`) and the CLI (`cadcraft-cli-<ver>-macos-universal.zip`) from the [releases page](https://github.com/storytold/cadcraft/releases). Check both against `SHA256SUMS.txt`. The CLI goes in a versioned folder with a symlink:

   ```bash
   mkdir -p ~/.local/opt
   cp -R cadcraft-cli-0.19.0-macos-universal ~/.local/opt/cadcraft-cli-0.19.0
   ln -sfn ~/.local/opt/cadcraft-cli-0.19.0/cadcraft-cli ~/.local/bin/cadcraft-cli
   ```

   Install check done on 2026-11-10: the CLI zip's SHA256 matched `SHA256SUMS.txt`, and the CLI is signed and notarised by the same Developer ID (team `DJ6XS33FX8`) as the app. The gpg signature wasn't checked because gpg isn't installed.
2. **Server:** the `.mcp.json` entry `cadcraft` runs `cadcraft-cli mcp --connect 127.0.0.1:7979 --lazy`, a bridge to the running app. `--lazy` lets Claude Code start before the app is open.
3. **Start the app with the control port:** `open -a CADCraft --args --control 7979`. A normal launch has no control port, and the bridge then fails on its first call. The port binds to loopback only and needs a per-session token, which the app writes to `~/.cache/cadcraft-control-7979.token` (owner-only) and the bridge reads by itself.
4. **Headless:** `cadcraft-cli mcp` (no `--connect`) has the same read tools on a file (use its `open` tool). `cadcraft-cli info|convert` works for one-off reads and renders.
5. **Read tools:** `query_entities` (handles and geometry), `inspect_drawing`, `find_text`, `execute` → `shapes` (area, perimeter) or `loops`, `render` (PNG). There are no change events, so re-query after the user says they edited.

Gotchas:

1. `inspect_drawing` output is too large for a whole plan (about 107k characters for 114 entities). Call it with `entities: false`, and use `query_entities` filtered by layer, window or selection.
2. `entityCount` includes paper space (120 in the sample apartment), while `query_entities` counts model space only (114).
3. The CADCraft window must stay open. `screenshot` saves the PNG to a temp folder under `/var/folders/...`.
4. **Handles survive edit and save** (tested 2026-11-10). Anonymous block names do **not** (`*U5` became `*U3`), so never use them as IDs.
5. Scripted `text` breaks on spaces (they act as Enter): use `execute text` with JSON. Set the current layer with `execute layer.current`. `new_drawing` can lose its reply (broken pipe): check the result with `inspect_drawing`.
6. **Reading DXF in Python:** ezdxf is *not* in the venv. For one-off reads: `uv run --no-project --with ezdxf python -I script.py file.dxf` on a DXF copy made with `cadcraft-cli convert`.
7. **Open question:** the app updates itself (`~/Library/Application Support/CADCraft/self-update.txt`; it went from 0.18.0 to 0.19.0 on first launch). It's not known yet whether that can be turned off, or what else the app sends over the network.

## 6. Moving or renaming the repo folder

Done once on 2026-11-29 (`~/GitHub/ifcopenshell-playground` → `~/GitHub/design-build-lab`, with the GitHub repo renamed the same day; GitHub redirects the old URL). After a move:

1. `rm -rf .venv && uv sync`: the venv stores absolute paths.
2. Open new terminals. A shell started before the move still exports the old `VIRTUAL_ENV`; uv warns about it and ignores it.
3. Reopen VS Code at the new path and reselect the `.venv` kernel in each notebook.
4. Claude Code may ask to approve `.mcp.json` again: approvals are kept per folder path.
5. Claude Code keeps session transcripts and memory per folder path (`~/.claude/projects/<path>/`). Sessions before the move are under the old path's folder (`...-GitHub-ifcopenshell-playground`); the memory folder there was empty, so nothing was carried over.
6. The links into `local/` are relative and survive a move of the whole repo.

## 7. Second clone on the home server, for the phone (set up 2026-12-03)

A clone on the home server lets Claude Code sessions run from the phone, through the Claude app's Remote Control.

1. **Where:** `~/workspace/design-build-lab` on the server. The server's own `~/workspace/CLAUDE.md` sets its rules: work on a branch and push it, never push to `main`, and the developer merges the pull request. The server already runs `claude remote-control` in tmux. On the phone, pick that machine, then this folder. Shell access works too: SSH over Tailscale (Termius), then `tmux` and `claude`.
2. **Git access:** HTTPS with a fine-grained token limited to selected repos. Add `design-build-lab` to the token before the first push.
3. **Attribution (A5):** the server's `~/.claude/settings.json` doesn't turn it off, so the clone carries its own `.claude/settings.local.json` with `attribution` empty. It's git-ignored: recreate it on a new clone.
4. **Python:** uv and `uv sync`, like the Mac. Both models rebuild on the server and pass `lab.ifc check` (Casa ATO 527, sample apartment 106, 0 issues), and the notebooks run with 0 errors (checked 2026-12-03). The notebook exports differ only in line endings and the xlsx timestamp: restore them with `git checkout -- sandbox/data`.
5. **Git-ignored files** (models, drawings, `local/`, `reference/`) don't travel through git. From the Mac: `scripts/sync_ignored.sh <ssh-host>` copies them one way, with no deletes (`--dry-run` first). It skips caches, `.bak` files and `.claude/`. Run it after drawing or modelling on the Mac. Files made on the server stay there until copied back by hand.
6. **What doesn't work there:** Blender MCP, Bonsai and CADCraft run on the Mac only. A server session can edit docs and scripts, run builds and checks, and read the synced PDFs. It can't open or change drawings. `build.py --live` needs CADCraft; without `--live`, the sample apartment builds from the synced entities JSON.
7. **Privacy:** Remote Control transcripts are stored at Anthropic, like any Claude Code session. `local/` (real names) is synced to the server, so the public-repo rules (A3, A4) still apply to everything committed from there.

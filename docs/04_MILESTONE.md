# Session milestone

Stand: 2026-12-03. Read this first when a session starts with "continue" or similar; update it at the end of each session. Nothing here is decided unless it's also in [01_DECISIONS.md](01_DECISIONS.md).

## 1. Where we are

1. **Repo reorganised (2026-11-29)** into the design-build lab layout (decisions A1, A2, A4): `projects/`, `sandbox/`, `src/lab/`, `apps/`, numbered `docs/`. Address files moved into `local/`. Committed as `a2dcf86` and pushed; the GitHub repo and the local folder are both renamed `design-build-lab` (steps after a move: [02_SETUP.md](02_SETUP.md) section 6). After the move, both models rebuilt and passed `lab.ifc check` (Casa ATO 527, sample apartment 106 elements, 0 issues); every element of the sample apartment kept its GlobalId; all 6 notebooks ran with 0 errors and the CSV exports didn't change.
2. **Niche shelving**, the active project. Working on the shelves first; the design is not closed.
   - Decided 2026-12-03: 3-Schichtplatte 19 mm, 50 mm standoff, shelves 2205 long, 6 brackets at 401 centres. The niche width (2305) is checked. The elevation (DWG and PDF) is redrawn.
   - Still proposed: 240 deep with a 10 mm wall gap. No lipping tools: sand and break the edges instead.
   - Details in the project README, section "Shelves: structure and board".
3. **Sample apartment:** first model built; the round trip (edit, `--live` rebuild, reload, compare GlobalIds) is untested.
4. **Casa ATO:** built; GlobalIds are still random (switch to `lab.ifc.stable_guid`).
5. **Phone access (2026-12-03):** a second clone on the home server, `~/workspace/design-build-lab`, reached through Remote Control in the Claude app. Both models build and pass the check there. The git-ignored files are synced from the Mac with `scripts/sync_ignored.sh`. Pushing from the server waits on adding the repo to the server's GitHub token. Details: [02_SETUP.md](02_SETUP.md) section 7.

## 2. Next steps

1. Niche shelving: confirm the shelf depth (240 + 10 gap); measure the return, window reveal and sill, ceiling and the cavity behind the gypsum board; then the plinth and top-line questions. Buy the 3-Schichtplatte and have it cut to 3 × 2205.
2. Sample apartment: test that handles survive move, stretch and undo; run the edit-and-rebuild round trip; agree the layer and block conventions; confirm the real heights.
3. Casa ATO: stable GlobalIds, then quantities.
4. Housekeeping: add `design-build-lab` to the home server's GitHub token; try a first phone session through Remote Control.

## 3. Session log

| Date | What happened |
| --- | --- |
| 2026-11-08/09 | Repo cleanup, dependency upgrade, notebooks stripped and verified, Blender/Bonsai updated, Blender MCP set up |
| 2026-11-09 | FZK-Haus edits in Bonsai over MCP: first test, barrel roof |
| 2026-11-09/10 | Casa ATO from photos, plus MEP |
| 2026-11-10 | CADCraft set up; sample apartment read and built |
| 2026-11-25 | Repo made public; apartment anonymised; Claude attribution turned off |
| 2026-11-29 | Niche shelving carried over from the web chats, elevation drawn; shelf board questions; repo reorganised as `design-build-lab` |
| 2026-12-03 | Shelves decided (3-Schichtplatte 19 mm, 50 standoff) and redrawn; second clone on the home server for phone sessions, with the ignored-file sync |

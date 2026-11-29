# Session milestone

Stand: 2026-11-29. Read this first when a session starts with "continue" or similar; update it at the end of each session. Nothing here is decided unless it's also in [01_DECISIONS.md](01_DECISIONS.md).

## 1. Where we are

1. **Repo reorganised (2026-11-29)** into the design-build lab layout (decisions A1, A2, A4): `projects/`, `sandbox/`, `src/lab/`, `apps/`, numbered `docs/`. Address files moved into `local/`. Committed as `a2dcf86` and pushed; the GitHub repo and the local folder are both renamed `design-build-lab` (steps after a move: [02_SETUP.md](02_SETUP.md) section 6). After the move, both models rebuilt and passed `lab.ifc check` (Casa ATO 527, sample apartment 106 elements, 0 issues); every element of the sample apartment kept its GlobalId; all 6 notebooks ran with 0 errors and the CSV exports didn't change.
2. **Niche shelving**, the active project. Working on the shelves first; the design is not closed.
   - Proposed, not confirmed: standoff 50 mm instead of 100 (shelves about 2205 long), 240 deep with a 10 mm wall gap, 6 brackets at about 400 mm.
   - Board: comparing Toom's Leimholzplatte 27 mm (edge-glued solid panel) and 3-Schichtplatte 19 mm (three-layer panel; the recommendation: stays flat, cut anywhere, no lipping). No lipping tools: sand and break the edges instead.
   - The sag check, the board options and the cutting notes are written up in the project README, section "Shelves: structure and board (proposal)".
   - The elevation still shows the 100 mm standoff.
3. **Sample apartment:** first model built; the round trip (edit, `--live` rebuild, reload, compare GlobalIds) is untested.
4. **Casa ATO:** built; GlobalIds are still random (switch to `lab.ifc.stable_guid`).

## 2. Next steps

1. Niche shelving: once the board and standoff are decided, update its README and redraw shelves and brackets in the elevation. Measure the niche.
2. Sample apartment: test that handles survive move, stretch and undo; run the edit-and-rebuild round trip; agree the layer and block conventions; confirm the real heights.
3. Casa ATO: stable GlobalIds, then quantities.
4. Housekeeping: none open after the reorganisation.

## 3. Session log

| Date | What happened |
| --- | --- |
| 2026-11-08/09 | Repo cleanup, dependency upgrade, notebooks stripped and verified, Blender/Bonsai updated, Blender MCP set up |
| 2026-11-09 | FZK-Haus edits in Bonsai over MCP: first test, barrel roof |
| 2026-11-09/10 | Casa ATO from photos, plus MEP |
| 2026-11-10 | CADCraft set up; sample apartment read and built |
| 2026-11-25 | Repo made public; apartment anonymised; Claude attribution turned off |
| 2026-11-29 | Niche shelving carried over from the web chats, elevation drawn; shelf board questions; repo reorganised as `design-build-lab` |

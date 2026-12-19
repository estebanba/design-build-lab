# Apps

Node apps of the lab: an Express + TypeScript back end and a Vite + React + TypeScript front end per app. The layout and rules are in [docs/03_CONVENTIONS.md](../docs/03_CONVENTIONS.md) section 5. Each app documents itself in its own `README.md` and `SPEC.md`.

| App | What it is |
| --- | --- |
| [workbench](workbench/README.md) | The lab's one app (decision D1): every project in a 3D viewer, parametric projects with inputs, drawings, tables and checks |

## Ports

Fixed per app (`strictPort` in Vite), so nothing collides. Taken outside this repo: 5173 and 5180 (other Vite projects), 4100 and 5420 (Schotter).

| App | Back end | Front end |
| --- | --- | --- |
| workbench | 4200 | 5430 |
| (next app) | 4210 | 5440 |

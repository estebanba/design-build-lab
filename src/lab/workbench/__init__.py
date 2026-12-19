"""The bridge between the lab's projects and the workbench app (apps/workbench).

A project joins the app in one of two ways:

1. **Viewer only**: it has IFC files in `projects/<name>/models/`. The app lists them and opens them in its 3D view.
2. **Parametric**: its `build.py` also defines `WORKBENCH` (title, summary, the inputs as `params`) and
   `workbench(values, out_dir) -> dict`. The app draws the inputs form from `params`, and on every change
   calls `workbench()`, which builds into `out_dir` (never into the project's own shop/ or models/) and
   returns the views as data: `elements`, `tables`, `checks`, `drawings` (SVG text), `summary`, `notes`
   and the `model` file name.

Every element, table row and drawing shape carries the element's IFC GlobalId (`ids`, `data-id`), so a
selection in one view shows in all the others.

    uv run python -m lab.workbench list
    uv run python -m lab.workbench describe niche-shelving
    uv run python -m lab.workbench build niche-shelving --values '{"shelf_d": 250}' --out /tmp/wb
"""

from .drawing import ortho_svg  # noqa: F401


def row(cells: list, ids: list[str] | None = None, ok: bool | None = None, link: str | None = None) -> dict:
    """One table row: its cells, the GlobalIds it stands for, and for checks whether it passes."""
    return {"cells": list(cells), "ids": list(ids or []), "ok": ok, "link": link}


def table(id: str, title: str, columns: list[str], rows: list[dict]) -> dict:
    return {"id": id, "title": title, "columns": list(columns), "rows": rows}

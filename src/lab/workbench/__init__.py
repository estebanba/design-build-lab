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
    uv run python -m lab.workbench describe kitchen-niche
    uv run python -m lab.workbench build kitchen-niche --values '{"shelf_d": 250}' --out /tmp/wb
"""

from .drawing import ortho_svg  # noqa: F401


def row(cells: list, ids: list[str] | None = None, ok: bool | None = None, link: str | None = None) -> dict:
    """One table row: its cells, the GlobalIds it stands for, and for checks whether it passes."""
    return {"cells": list(cells), "ids": list(ids or []), "ok": ok, "link": link}


def table(id: str, title: str, columns: list[str], rows: list[dict], link_col: str | None = None) -> dict:
    """A table; `link_col` names the column whose cell shows each row's `link` (a supplier, say)."""
    t = {"id": id, "title": title, "columns": list(columns), "rows": rows}
    if link_col is not None:
        t["link_col"] = list(columns).index(link_col)
    return t


def stat(label: str, number: float | None = None, unit: str = "", *, of: float | None = None,
         approx: bool = False, text: str | None = None, ok: bool | None = None, help: str | None = None) -> dict:
    """One summary value. Give the `number` (with `unit`, the limit it is checked against as `of`, and
    `approx` for an estimate) and the app formats it; `text` is for a value that isn't a number ("all pass").
    `value` is always filled as plain text too, for anything that only reads text."""
    if text is None:
        n = f"{number:.0f}" if approx else f"{number:g}"
        text = ("about " if approx else "") + n + (f" of {of:g}" if of is not None else "") + (f" {unit}" if unit else "")
    item: dict = {"label": label, "value": text}
    if number is not None:
        item.update(number=number, unit=unit or None, of=of, approx=approx or None)
    if ok is not None:
        item["ok"] = ok
    if help:
        item["help"] = help
    return {k: v for k, v in item.items() if v is not None}

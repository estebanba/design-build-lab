"""The bridge between the lab's projects and the workbench app (apps/workbench).

A project joins the app in one of two ways:

1. **Viewer only**: it has IFC files in `projects/<name>/models/`. The app lists them and opens them in its 3D view.
2. **Parametric**: its `build.py` also defines `WORKBENCH` (title, summary, the inputs as `params`) and
   `workbench(values, out_dir) -> dict`. The app draws the inputs form from `params`, and on every change
   calls `workbench()`, which builds into `out_dir` (never into the project's own shop/ or models/) and
   returns the views as data: `elements`, `tables`, `checks`, `drawings` (SVG text), `summary`, `notes`
   and the `model` file name; optionally `handles`, the inputs that can be dragged in the views (`handles()`).
   Drawings can be cut from the model just written (`lab.workbench.cut`), as the kitchen niche does.

A project that opens as a model shows the drawings Bonsai made from it (SVGs next to the IFC; the app serves them).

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


AXES = "xyz"


def _bbox(shapes: list[dict]) -> list[tuple[float, float]]:
    return [(min(s["min"][a] for s in shapes), max(s["min"][a] + s["size"][a] for s in shapes)) for a in range(3)]


def handles(boxes_of, values: dict, grips: dict[str, list[str]], guid_of: dict[str, str], params: list[dict],
            delta: float = 10.0) -> list[dict]:
    """Drag handles for the app's views: which elements you grab to change an input, and how every element
    moves when it changes, so the app can preview a drag exactly and turn it into a value.

    `boxes_of(values)` gives each element key's boxes (`{key: [{"min", "size"}]}`, the build's own element
    code run against `lab.furniture.ifc.ShapeRecorder`). `grips` maps an input's key to the element keys you
    grab it by (a key ending in "/" is a prefix). Each input is changed by `delta` (or -`delta` when that is
    refused or out of range) and the boxes compared: an element's effect is how far its low and high faces move
    along an axis per unit of the input (1 and 1: it moves along; 0 and 1: it stretches; 0.33: a third)."""
    by_key = {p["key"]: p for p in params}
    before = {k: _bbox(v) for k, v in boxes_of(values).items() if v}
    out = []
    for key, grip in grips.items():
        p = by_key[key]
        after = None
        for d in (delta, -delta):
            v = values[key] + d
            if (p.get("min") is not None and v < p["min"]) or (p.get("max") is not None and v > p["max"]):
                continue
            try:
                after = {k: _bbox(s) for k, s in boxes_of({**values, key: v}).items() if s}
                break
            except ValueError:
                continue
        if after is None:
            continue
        effects = []
        for k, b0 in before.items():
            b1 = after.get(k)
            if b1 is None or k not in guid_of:
                continue
            for a in range(3):
                lo, hi = (b1[a][0] - b0[a][0]) / d, (b1[a][1] - b0[a][1]) / d
                if abs(lo) > 1e-6 or abs(hi) > 1e-6:
                    effects.append({"id": guid_of[k], "axis": AXES[a], "lo": round(lo, 4), "hi": round(hi, 4)})
        grabbed = [guid_of[k] for k in guid_of if any(k == g or (g.endswith("/") and k.startswith(g)) for g in grip)]
        moving = {e["id"] for e in effects}
        grabbed = [g for g in grabbed if g in moving]          # a grip that doesn't move would do nothing
        if grabbed:
            out.append({"param": key, "label": p.get("label", key), "grips": grabbed, "effects": effects})
    return out

"""CLI for the workbench app: JSON on stdout. See __init__.py for the project interface.

Exit codes: 0 ok; 2 the input was refused (stdout carries {"error": message}); 1 anything else
(traceback on stderr).
"""

import argparse
import dataclasses
import importlib.util
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PROJECTS = ROOT / "projects"
IMAGE_DIRS = ("images", "drawings")              # where a project keeps pictures and drawing exports
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".svg", ".pdf"}
# Model folders outside the repo the app may open (another repo's models, e.g. ids-review's clinic), listed in
# a git-ignored file because the paths are this machine's: {"<id>": {"title", "subtitle", "models": "<folder>"}}
EXTERNAL = Path(os.environ.get("WORKBENCH_EXTERNAL", ROOT / "local" / "workbench-external.json"))


def external() -> dict[str, dict]:
    """The allow-listed outside model folders (empty when there is no list)."""
    if not EXTERNAL.is_file():
        return {}
    out = {}
    for pid, v in json.loads(EXTERNAL.read_text()).items():
        d = Path(os.path.expanduser(v.get("models", ""))).resolve()
        if re.fullmatch(r"[a-z0-9][a-z0-9-]{0,59}", pid) and d.is_dir() and not (PROJECTS / pid).exists():
            a = (ROOT / v["analyse"]).resolve() if v.get("analyse") else None
            out[pid] = {**v, "models": d, "analyse": a if a and a.is_file() and a.is_relative_to(ROOT) else None}
    return out


def models_dir(pid: str) -> Path:
    """Where a project's models are: its models/ folder, or an allow-listed outside folder."""
    ext = external().get(pid)
    return ext["models"] if ext else _project_dir(pid) / "models"


def _readme(d: Path) -> tuple[str, str, str]:
    """(title, subtitle, status) from the project README: the H1 split at its colon, the Status line."""
    text = (d / "README.md").read_text() if (d / "README.md").exists() else ""
    h1 = next((ln[2:].strip() for ln in text.splitlines() if ln.startswith("# ")), d.name)
    title, _, subtitle = h1.partition(":")
    m = re.search(r"^Status:\s*(.+)$", text, re.M)
    status = re.sub(r"[*`]", "", m.group(1)).strip() if m else ""
    status = status.split(". ")[0].rstrip(".") if status else ""
    return title.strip(), subtitle.strip(), status


def _project_dir(pid: str) -> Path:
    d = (PROJECTS / pid).resolve()
    if d.parent != PROJECTS or not d.is_dir():
        raise ValueError(f"no project {pid!r}")
    return d


def analysis_script(pid: str) -> Path | None:
    """A model project's analysis (`analyse(ifc_path) -> {tables, checks, summary}`): `analyse.py` in the
    project, or the script the allow-list names for an outside folder. It reads the model; it makes nothing."""
    ext = external().get(pid)
    if ext:
        return ext["analyse"]
    p = PROJECTS / pid / "analyse.py"
    return p if p.is_file() else None


def list_projects() -> list[dict]:
    out = []
    for d in sorted(p for p in PROJECTS.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))):
        title, subtitle, status = _readme(d)
        build = d / "build.py"
        parametric = build.exists() and "WORKBENCH = " in build.read_text()
        models = [{"file": f.name, "bytes": f.stat().st_size}
                  for f in sorted((d / "models").glob("*.ifc"))] if (d / "models").is_dir() else []
        images = [{"file": f.name, "folder": sub, "bytes": f.stat().st_size}
                  for sub in IMAGE_DIRS if (d / sub).is_dir()
                  for f in sorted((d / sub).iterdir()) if f.is_file() and f.suffix.lower() in IMAGE_TYPES]
        out.append({"id": d.name, "title": title, "subtitle": subtitle, "status": status,
                    "parametric": parametric, "models": models, "images": images,
                    "analysis": not parametric and (d / "analyse.py").is_file()})
    for pid, v in external().items():
        models = [{"file": f.name, "bytes": f.stat().st_size} for f in sorted(v["models"].glob("*.ifc"))]
        out.append({"id": pid, "title": v.get("title", pid), "subtitle": v.get("subtitle", ""),
                    "status": "outside the lab: models only", "parametric": False, "models": models,
                    "images": [], "external": True, "analysis": v["analyse"] is not None})
    return out


def _load(pid: str):
    path = _project_dir(pid) / "build.py"
    if not path.exists() or "WORKBENCH = " not in path.read_text():     # don't run other build scripts
        raise ValueError(f"{pid} has no workbench interface in build.py (viewer only)")
    spec = importlib.util.spec_from_file_location(f"workbench_project_{pid.replace('-', '_')}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if not hasattr(mod, "WORKBENCH") or not hasattr(mod, "workbench"):
        raise ValueError(f"{pid} has no workbench interface in build.py")
    return mod


def _check(path: Path) -> dict:
    """The lab's acceptance check (lab.ifc), as data."""
    import ifcopenshell
    from lab.ifc import triangulate, validate
    model = ifcopenshell.open(str(path))
    issues = validate(model)
    done, failed = triangulate(model)
    return {"schema": model.schema, "issues": len(issues), "triangulated": done, "failed": len(failed),
            "ok": not issues and not failed,
            "messages": [str(s.get("message", s)) for s in issues[:10]]}


def _json_default(o):
    if dataclasses.is_dataclass(o):
        d = dataclasses.asdict(o)
        return {k: v for k, v in d.items() if k in
                ("key", "name", "brand", "spec", "unit", "price", "price_status", "price_date", "supplier", "url")}
    if hasattr(o, "item") and callable(o.item):          # a NumPy scalar (a check's result computed with NumPy)
        return o.item()
    raise TypeError(f"not JSON: {type(o).__name__}")


def main() -> int:
    ap = argparse.ArgumentParser(prog="python -m lab.workbench")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    p = sub.add_parser("describe")
    p.add_argument("project")
    p = sub.add_parser("build")
    p.add_argument("project")
    p.add_argument("--values", default="{}", help="JSON object: input key to value")
    p.add_argument("--out", required=True, help="folder for the model")
    p = sub.add_parser("drawings", help="plans, sections and an elevation cut from one of the project's models")
    p.add_argument("project")
    p.add_argument("--file", required=True, help="a model in the project's models/ folder")
    p = sub.add_parser("analyse", help="a model project's tables and checks, read from one of its models")
    p.add_argument("project")
    p.add_argument("--file", required=True, help="a model in the project's models/ folder")
    p = sub.add_parser("sync", help="the input values that explain the changes in an edited copy of a build")
    p.add_argument("project")
    p.add_argument("--file", required=True, help="the edited copy, in the project's models/ folder")
    p.add_argument("--values", required=True, help="JSON: the inputs the copy was built from")
    p.add_argument("--base", default=None, help="the copy as it was made (ifcdiff then says what changed)")
    a = ap.parse_args()
    try:
        if a.cmd == "list":
            result = {"projects": list_projects()}
        elif a.cmd == "describe":
            result = _load(a.project).WORKBENCH
        elif a.cmd == "drawings":
            from .cut import model_drawings
            path = models_dir(a.project) / Path(a.file).name
            if not path.is_file():
                raise ValueError(f"no model {a.file} in {a.project}")
            result = {"drawings": model_drawings(path)}
        elif a.cmd == "analyse":
            script = analysis_script(a.project)
            if script is None:
                raise ValueError(f"{a.project} has no analysis")
            path = models_dir(a.project) / Path(a.file).name
            if not path.is_file():
                raise ValueError(f"no model {a.file} in {a.project}")
            spec = importlib.util.spec_from_file_location(f"analyse_{a.project.replace('-', '_')}", script)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            result = mod.analyse(path)
        elif a.cmd == "sync":
            from .sync import from_ifc
            path = models_dir(a.project) / Path(a.file).name
            if not path.is_file():
                raise ValueError(f"no model {a.file} in {a.project}")
            values = json.loads(a.values)
            if not isinstance(values, dict):
                raise ValueError("--values must be a JSON object")
            base = models_dir(a.project) / Path(a.base).name if a.base else None
            result = from_ifc(_load(a.project), values, path, base)
        else:
            values = json.loads(a.values)
            if not isinstance(values, dict):
                raise ValueError("--values must be a JSON object")
            out = Path(a.out)
            out.mkdir(parents=True, exist_ok=True)
            result = _load(a.project).workbench(values, out)
            result["check"] = _check(out / result["model"])
    except ValueError as e:
        print(json.dumps({"error": str(e)}))
        return 2
    print(json.dumps(result, default=_json_default))
    return 0


if __name__ == "__main__":
    sys.exit(main())

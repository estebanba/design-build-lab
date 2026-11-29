"""IFC helpers shared by the project build scripts.

    uv run python -m lab.ifc check projects/casa-ato/models/casa-ato.ifc [more.ifc ...]

`check` is the lab's acceptance test for a generated model (docs/03_CONVENTIONS.md):
the schema validation must report 0 issues, and every product with a body
representation must triangulate. It exits non-zero otherwise.
"""

import argparse
import multiprocessing
import sys
import uuid

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.guid
import ifcopenshell.validate


def stable_guid(namespace: uuid.UUID, key: str) -> str:
    """GlobalId derived from a stable key (UUID5), so a rebuild keeps the same ids."""
    return ifcopenshell.guid.compress(uuid.uuid5(namespace, key).hex)


def validate(model) -> list:
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, logger)
    return logger.statements


def triangulate(model) -> tuple[int, list]:
    """Return (number triangulated, products with a representation that failed)."""
    wanted = {p.id(): p for p in model.by_type("IfcProduct") if p.Representation}
    settings = ifcopenshell.geom.settings()
    done = set()
    it = ifcopenshell.geom.iterator(settings, model, multiprocessing.cpu_count())
    if it.initialize():
        while True:
            done.add(it.get().id)
            if not it.next():
                break
    failed = [p for i, p in wanted.items() if i not in done]
    return len(done), failed


def check(path: str) -> bool:
    model = ifcopenshell.open(path)
    issues = validate(model)
    ok_count, failed = triangulate(model)
    print(f"{path} ({model.schema}): {len(issues)} validation issues, "
          f"{ok_count} triangulated, {len(failed)} failed")
    for s in issues[:20]:
        print("  issue:", s.get("message", s))
    for p in failed[:20]:
        print(f"  no geometry: #{p.id()} {p.is_a()} {p.Name!r}")
    return not issues and not failed


def main():
    ap = argparse.ArgumentParser(description="Validate and triangulate IFC models")
    ap.add_argument("command", choices=["check"])
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    results = [check(f) for f in a.files]
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()

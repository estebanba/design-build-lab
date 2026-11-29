"""Shared tooling for the design-build lab: CADCraft and Blender MCP clients, IFC helpers.

    uv run python -m lab.cadcraft out.json [--file drawing.dwg]   # read a CADCraft drawing to JSON
    uv run python -m lab.blender_mcp '[["get_scene_info", {}]]'   # call Blender MCP tools directly
    uv run python -m lab.ifc check model.ifc                      # validate and triangulate a model

`lab/blender/` holds scripts that run inside Blender, not in the venv.
"""

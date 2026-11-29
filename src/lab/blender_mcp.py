"""Call Blender MCP tools directly over stdio, without Claude Code's MCP integration.

Useful for smoke tests or when the session hasn't loaded the `blender` server.
Requires Blender running with the add-on started (localhost:9876).

Usage:
  uv run python -m lab.blender_mcp '[["get_addon_status", {}], ["get_scene_info", {}]]'
  uv run python -m lab.blender_mcp '[["execute_blender_code", {"code": "import bpy; print(bpy.app.version_string)"}]]'

Standard library only, so `python3 src/lab/blender_mcp.py ...` works too. The server version and
environment match `.mcp.json`; keep them in step when upgrading.
"""
import json
import os
import subprocess
import sys

ENV = {**os.environ, "DISABLE_TELEMETRY": "true", "BLENDERMCP_NO_UPDATE_CHECK": "1",
       "BLENDER_HOST": "localhost", "BLENDER_PORT": "9876"}
SERVER = ["uvx", "mcp-for-blender==2.2.7"]


def call(calls):
    """Run [[tool, arguments], ...] in one server session; print each reply."""
    proc = subprocess.Popen(SERVER, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, env=ENV, text=True)

    def send(msg):
        proc.stdin.write(json.dumps(msg) + "\n")
        proc.stdin.flush()

    def recv(msg_id):
        while True:
            msg = json.loads(proc.stdout.readline())
            if msg.get("id") == msg_id:
                return msg

    try:
        send({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
            "protocolVersion": "2025-06-18", "capabilities": {},
            "clientInfo": {"name": "lab.blender_mcp", "version": "0"}}})
        recv(1)
        send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        for n, (name, args) in enumerate(calls, start=2):
            send({"jsonrpc": "2.0", "id": n, "method": "tools/call", "params": {"name": name, "arguments": args}})
            reply = recv(n)
            print(f"### {name}")
            for item in reply.get("result", {}).get("content", []) or [reply.get("error")]:
                print(item.get("text", item) if isinstance(item, dict) else item)
    finally:
        proc.terminate()


if __name__ == "__main__":
    call(json.loads(sys.argv[1]))

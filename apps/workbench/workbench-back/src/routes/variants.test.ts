import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// a throwaway projects folder with one parametric project; set before the routes read the config
const root = mkdtempSync(path.join(tmpdir(), "workbench-test-"));
process.env.WORKBENCH_PROJECTS = root;
mkdirSync(path.join(root, "demo"));
writeFileSync(path.join(root, "demo", "build.py"), "# a project with a build script\n");

let server: Server;
let base = "";
const call = async (method: string, url: string, body?: unknown) => {
  const r = await fetch(base + url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
};

beforeAll(async () => {
  const express = (await import("express")).default;
  const { variants, lookup } = await import("./variants.js");
  // the demo project's inputs, as `describe` would give them (no Python in these tests)
  lookup.params = async () => [
    { key: "width", label: "Width", type: "number", min: 300, max: 600 },
    { key: "corner", label: "Corner", type: "choice", choices: ["open", "door"] },
  ];
  const { LabError } = await import("../python.js");
  const app = express();
  app.use(express.json());
  app.use("/api", variants);
  app.use((err: unknown, _req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }, _next: unknown) => {
    res.status(err instanceof LabError ? err.status : 500).json({ error: (err as Error).message });
  });
  await new Promise<void>((ok) => (server = app.listen(0, "127.0.0.1", () => ok())));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/projects/demo/variants`;
});
afterAll(() => {
  server?.close();
  rmSync(root, { recursive: true, force: true });
});

describe("variants API", () => {
  it("creates a variant with version 1", async () => {
    const r = await call("POST", "", { name: "Corner with a door", message: "first", values: { width: 400 } });
    expect(r.status).toBe(201);
    expect(r.body.id).toBe("corner-with-a-door");
    expect(r.body.versions.map((v: { v: number }) => v.v)).toEqual([1]);
  });

  it("refuses a second variant with the same name, whatever the case and spaces (review B31)", async () => {
    expect((await call("POST", "", { name: "corner  with a DOOR ", values: {} })).status).toBe(409);
  });

  it("refuses a version that changes nothing", async () => {
    expect((await call("POST", "/corner-with-a-door/versions", { values: { width: 400 } })).status).toBe(409);
  });

  it("keeps every version when ten saves arrive at once (review P5)", async () => {
    const saves = Array.from({ length: 10 }, (_, i) => call("POST", "/corner-with-a-door/versions", { message: `m${i}`, values: { width: 401 + i } }));
    expect((await Promise.all(saves)).every((r) => r.status === 201)).toBe(true);
    const file = JSON.parse(readFileSync(path.join(root, "demo", "variants", "corner-with-a-door.json"), "utf8"));
    expect(file.versions.map((v: { v: number }) => v.v)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("lists the readable variants and names an unreadable file (review P2)", async () => {
    writeFileSync(path.join(root, "demo", "variants", "broken.json"), '{"name": ');
    const r = await call("GET", "");
    expect(r.body.variants.map((v: { id: string }) => v.id)).toEqual(["corner-with-a-door"]);
    expect(r.body.invalid).toEqual([{ file: "broken.json", error: "not valid JSON" }]);
  });

  it("rejects ids that could leave the folder", async () => {
    expect((await call("DELETE", "/..%2F..%2Fbuild")).status).toBeGreaterThanOrEqual(400);
    expect(readFileSync(path.join(root, "demo", "build.py"), "utf8")).toContain("build script");
  });

  it("deletes a variant", async () => {
    expect((await call("DELETE", "/corner-with-a-door")).status).toBe(204);
    expect((await call("DELETE", "/corner-with-a-door")).status).toBe(404);
  });

  it("refuses values the project's inputs don't allow (422), and names them", async () => {
    const r = await call("POST", "", { name: "Bad values", values: { width: 900, corner: "drawer", depth: 3 } });
    expect(r.status).toBe(422);
    expect(r.body.error).toContain("Width: 900 is outside 300 to 600");
    expect(r.body.error).toContain("Corner: drawer is not one of open, door");
    expect(r.body.error).toContain("depth is not an input");
    const ok = await call("POST", "", { name: "Good values", values: { width: 450, corner: "door" } });
    expect(ok.status).toBe(201);
    expect((await call("POST", `/${ok.body.id}/versions`, { values: { width: "wide" } })).status).toBe(422);
  });
});

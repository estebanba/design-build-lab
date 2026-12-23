import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// a list and a projects folder of its own, set before config.ts reads them
const root = mkdtempSync(path.join(tmpdir(), "workbench-ext-"));
const models = path.join(root, "outside");
mkdirSync(models);
mkdirSync(path.join(root, "projects", "real"), { recursive: true });
process.env.WORKBENCH_PROJECTS = path.join(root, "projects");
process.env.WORKBENCH_EXTERNAL = path.join(root, "external.json");
writeFileSync(process.env.WORKBENCH_EXTERNAL, JSON.stringify({ clinic: { models }, real: { models }, "../up": { models } }));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("models from outside the lab", () => {
  it("serves only listed folders, never over a real project", async () => {
    const { modelsDir } = await import("./config.js");
    expect(modelsDir("clinic")).toBe(models);
    expect(modelsDir("real")).toBe(path.join(root, "projects", "real", "models"));
    expect(modelsDir("other")).toBe(path.join(root, "projects", "other", "models"));
  });
});

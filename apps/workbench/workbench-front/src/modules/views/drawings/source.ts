import { useEffect, useState } from "react";
import { api, ApiError } from "../../../core/api";
import type { Drawing } from "../../../core/types";
import { useBuild } from "../../build/state";
import { useModel } from "../../model/state";
import { useProject } from "../../project/state";

// one request per model file, shared by the picker and the sheet (and kept for the session)
const cache = new Map<string, Promise<Drawing[]>>();

/** The drawings to show: a parametric project's come with each build; a project that opens as a model gets
 * plans, sections and an elevation cut from the model file shown (the back end cuts it once). */
export function useDrawings(): { drawings: Drawing[]; state: "ready" | "loading" | "error"; error: string } {
  const { project } = useProject();
  const { result } = useBuild();
  const { modelFile } = useModel();
  const key = project && !project.parametric && modelFile ? `${project.id}/${modelFile}` : null;
  const [got, setGot] = useState<{ key: string; drawings: Drawing[]; error: string } | null>(null);
  useEffect(() => {
    if (!key || !project || !modelFile) return;
    let live = true;
    let job = cache.get(key);
    if (!job) {
      job = api.modelDrawings(project.id, modelFile).then((r) => r.drawings);
      cache.set(key, job);
      job.catch(() => cache.delete(key));
    }
    job.then(
      (drawings) => live && setGot({ key, drawings, error: "" }),
      (e) => live && setGot({ key, drawings: [], error: e instanceof ApiError ? e.message : "the drawings could not be made" }),
    );
    return () => {
      live = false;
    };
  }, [key, project, modelFile]);
  if (project?.parametric) return { drawings: result?.drawings ?? [], state: result ? "ready" : "loading", error: "" };
  if (!key) return { drawings: [], state: "ready", error: "" };
  if (!got || got.key !== key) return { drawings: [], state: "loading", error: "" };
  return { drawings: got.drawings, state: got.error ? "error" : "ready", error: got.error };
}

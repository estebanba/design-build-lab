import { useEffect, useState } from "react";
import { api, ApiError } from "../../core/api";
import type { SummaryItem, Table } from "../../core/types";
import { useBuild } from "../build/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";

export interface Analysis { tables: Table[]; checks: Table[]; summary: SummaryItem[] }

// one request per model file version, shared by every view that shows a part of it
const cache = new Map<string, Promise<Analysis>>();

/** The tables, checks and summary to show: a parametric project's come with each build; a model project with
 * an analysis (its `analyse.py`) gets them read from the model shown, made in Bonsai or anywhere else. */
export function useOutcome(): Analysis & { state: "ready" | "loading" | "error" | "none"; error: string } {
  const { project } = useProject();
  const { result } = useBuild();
  const { modelFile } = useModel();
  const key = project && !project.parametric && project.analysis && modelFile ? `${project.id}/${modelFile}` : null;
  const [got, setGot] = useState<{ key: string; a: Analysis | null; error: string } | null>(null);
  useEffect(() => {
    if (!key || !project || !modelFile) return;
    let live = true;
    let job = cache.get(key);
    if (!job) {
      job = api.modelAnalysis(project.id, modelFile);
      cache.set(key, job);
      job.catch(() => cache.delete(key));
    }
    job.then((a) => live && setGot({ key, a, error: "" }),
      (e) => live && setGot({ key, a: null, error: e instanceof ApiError ? e.message : "the analysis failed" }));
    return () => {
      live = false;
    };
  }, [key, project, modelFile]);
  const empty = { tables: [], checks: [], summary: [] };
  if (project?.parametric) {
    return result ? { tables: result.tables, checks: result.checks, summary: result.summary, state: "ready", error: "" } : { ...empty, state: "loading", error: "" };
  }
  if (!key) return { ...empty, state: "none", error: "" };
  if (!got || got.key !== key) return { ...empty, state: "loading", error: "" };
  return got.a ? { ...got.a, state: "ready", error: "" } : { ...empty, state: "error", error: got.error };
}

/** Forget cached analyses (after a model file changed on disk, say). */
export const forgetAnalyses = () => cache.clear();

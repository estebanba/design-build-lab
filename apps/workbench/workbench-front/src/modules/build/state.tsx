import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../../core/api";
import type { BuildResult, Values } from "../../core/types";
import { useDesign } from "../design/state";
import { useProject } from "../project/state";

/** The build: the design's values sent to the project's build.py, 300 ms after the last change. */
export interface BuildState {
  result: BuildResult | null;
  building: boolean;
  /** the last build's error, or why the inputs couldn't be read */
  buildError: string | null;
  rebuild: () => void;
  /** how many times Rebuild was pressed: a view that caches builds starts again when it changes */
  rebuilds: number;
  /** one build of these values outside the debounce (Compare's columns): the same route, cache and error text */
  buildOnce: (values: Values, signal?: AbortSignal) => Promise<BuildResult>;
}

/** The reason a build failed, in one line: the back end's message and the last line of Python's traceback. */
export const buildMessage = (e: unknown) =>
  e instanceof ApiError ? (e.detail ? `${e.message}: ${e.detail.trim().split("\n").pop()}` : e.message) : "the build failed";

const Ctx = createContext<BuildState | null>(null);

export function useBuild(): BuildState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useBuild outside BuildProvider");
  return s;
}

export function BuildProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const { description, values, valuesFor, describeError } = useDesign();
  const [result, setResult] = useState<BuildResult | null>(null);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setResult(null);
    setError(null);
    setBuilding(false);
  }, [project]);

  // build on every change, 300 ms after the last keystroke; a newer build cancels the older one
  useEffect(() => {
    if (!project?.parametric || !description || valuesFor !== project.id) return;
    const ctl = new AbortController();
    setBuilding(true); // from the first keystroke: the line doesn't go off and on between keys
    const timer = setTimeout(() => {
      api.build(project.id, values, ctl.signal).then(
        (r) => {
          setResult(r);
          setError(null);
          setBuilding(false);
        },
        (e: Error) => {
          if (e.name === "AbortError") return;
          setError(buildMessage(e));
          setBuilding(false);
        },
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      ctl.abort(); // the next run of this effect sets building again; a project switch resets it
    };
  }, [project, description, values, valuesFor, tick]);

  const rebuild = useCallback(() => setTick((t) => t + 1), []);
  const buildOnce = useCallback((v: Values, signal?: AbortSignal) => {
    if (!project?.parametric) return Promise.reject(new ApiError(400, "this project has no build"));
    return api.build(project.id, v, signal);
  }, [project]);
  const buildError = describeError ?? error;
  const value = useMemo(() => ({ result, building, buildError, rebuild, rebuilds: tick, buildOnce }), [result, building, buildError, rebuild, tick, buildOnce]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

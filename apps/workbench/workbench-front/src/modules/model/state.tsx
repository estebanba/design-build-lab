import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../../core/api";
import type { Element, ElementInfo } from "../../core/types";
import type { LoadedModel } from "./ifc";

/** web-ifc and three are large (about 4 MB): loaded with the first model, not with the app (review E 2.9). */
const loadIfc: typeof import("./ifc").loadIfc = (...args) => import("./ifc").then((m) => m.loadIfc(...args));
import { useBuild } from "../build/state";
import { parseHash, useProject } from "../project/state";
import { read, write } from "../../core/storage";

export type { ElementInfo };
export type ModelInfo = (guid: string) => Promise<ElementInfo | null>;

/** The model on show and the links between the views: which elements exist, which are selected, hovered or
 * hidden. A parametric project's model comes from the build; a model project's from its IFC file. The IFC
 * is loaded here, not in the 3D view (review step 4), so Elements and Properties work with the 3D tab closed;
 * the views show the loaded model and never dispose it. */
export interface ModelState {
  modelFile: string | null;
  setModelFile: (f: string) => void;
  modelUrl: string | null;
  elements: Element[];
  /** the IFC in three.js objects, shared by the views; null while none is loaded */
  loaded: LoadedModel | null;
  load: { state: "empty" | "loading" | "ready" | "error"; error: string };
  /** GlobalId to sub-project id */
  partOf: Map<string, string>;
  /** reads one element's properties from the loaded model; null while none is loaded */
  modelInfo: ModelInfo | null;
  selection: string[];
  select: (ids: string[], additive?: boolean) => void;
  /** the element under the pointer: read it with useHover(), so a hover change doesn't re-render the app */
  setHover: (id: string | null) => void;
  /** sub-projects hidden in the 3D view and the drawings */
  hiddenParts: string[];
  togglePart: (id: string) => void;
}

const Ctx = createContext<ModelState | null>(null);
const HoverCtx = createContext<string | null>(null);
const NONE: Element[] = [];

export function useModel(): ModelState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useModel outside ModelProvider");
  return s;
}

/** The element under the pointer, in its own context: only the views that show it re-render. */
export const useHover = () => useContext(HoverCtx);

export function ModelProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const { result } = useBuild();
  // the file is kept with its project: on a switch, the first render sees the new project with the old file,
  // which must not be loaded as the new project's model (a 404)
  const [file, setFile] = useState<{ project: string; file: string | null } | null>(null);
  const modelFile = file && file.project === project?.id ? file.file : null;
  const [loaded, setLoaded] = useState<LoadedModel | null>(null);
  const [load, setLoad] = useState<ModelState["load"]>({ state: "empty", error: "" });
  const [selection, setSelection] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [hiddenParts, setHiddenParts] = useState<string[]>([]);
  const pendingSelect = useRef<string[]>(parseHash().select);

  useEffect(() => {
    setSelection([]);
    setHover(null);
    if (!project) return;
    setHiddenParts(read(`workbench.hidden.${project.id}`, []));
    const asked = parseHash().model;
    const known = asked && project.models.some((mf) => mf.file === asked) ? asked : null;
    setFile({ project: project.id, file: known ?? read(`workbench.model.${project.id}`, project.models[0]?.file ?? null) });
  }, [project]);

  // a selection asked for in the address arrives with the project or later (#/<project>?select=…)
  useEffect(() => {
    const onHash = () => {
      const { select, model, id } = parseHash();
      if (select.length) pendingSelect.current = select;
      if (model && id) setFile((cur) => (cur && cur.project === id && cur.file !== model ? { project: id, file: model } : cur));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const togglePart = useCallback((id: string) => {
    setHiddenParts((h) => {
      const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
      if (project) write(`workbench.hidden.${project.id}`, next);
      return next;
    });
  }, [project]);

  const setModelFile = useCallback((f: string) => {
    if (!project) return;
    setFile({ project: project.id, file: f });
    setSelection([]);
    write(`workbench.model.${project.id}`, f);
  }, [project]);

  const select = useCallback((ids: string[], additive = false) => {
    setSelection((cur) => {
      if (!additive) return ids;
      const set = new Set(cur);
      const allIn = ids.every((i) => set.has(i));
      ids.forEach((i) => (allIn ? set.delete(i) : set.add(i)));
      return [...set];
    });
  }, []);

  const modelUrl = project?.parametric
    ? (result?.modelUrl ?? null)
    : project && modelFile
      ? api.modelUrl(project.id, modelFile)
      : null;

  // load the IFC whenever its address changes; keep the shown one until the next is ready (a rebuild)
  useEffect(() => {
    if (!modelUrl) {
      setLoaded(null);
      setLoad({ state: "empty", error: "" });
      return;
    }
    const ctl = new AbortController();
    setLoad((s) => (s.state === "ready" ? s : { state: "loading", error: "" }));
    loadIfc(modelUrl, ctl.signal).then(
      (m) => {
        if (ctl.signal.aborted) return m.dispose();
        setLoaded(m);
        setLoad({ state: "ready", error: "" });
      },
      (e: Error) => {
        if (e.name === "AbortError") return;
        setLoaded(null);
        setLoad({ state: "error", error: e.message });
      },
    );
    return () => ctl.abort();
  }, [modelUrl]);
  // a model is freed once it is replaced: the views' cleanups (which take its group out of their scenes) run
  // in the same commit, before the next frame is drawn
  useEffect(() => () => loaded?.dispose(), [loaded]);
  const modelInfo = loaded?.info ?? null;

  const elements = useMemo(
    () => (project?.parametric ? (result?.elements ?? NONE) : (loaded?.elements ?? NONE)),
    [project, result, loaded],
  );
  const partOf = useMemo(() => new Map(elements.filter((e) => e.part).map((e) => [e.guid, e.part as string])), [elements]);

  // a rebuild that drops elements drops them from the selection too (Properties showed a raw GlobalId)
  useEffect(() => {
    if (!elements.length) return;
    const known = new Set(elements.map((e) => e.guid));
    setSelection((cur) => (cur.every((g) => known.has(g)) ? cur : cur.filter((g) => known.has(g))));
  }, [elements]);

  // a selection asked for in the address: applied once the elements are known; an id without geometry (a stair
  // made of flights, a storey) selects what it stands for
  useEffect(() => {
    const want = pendingSelect.current;
    if (!want.length || !elements.length) return;
    const known = new Set(elements.map((e) => e.guid));
    pendingSelect.current = [];
    const expanded = want.flatMap((g) => (known.has(g) ? [g] : (loaded?.parts.get(g) ?? []).filter((p) => known.has(p))));
    setSelection([...new Set(expanded)]);
  }, [elements, loaded]);

  const value = useMemo(() => ({
    modelFile, setModelFile, modelUrl, elements, loaded, load, partOf, modelInfo, selection, select, setHover,
    hiddenParts, togglePart,
  }), [modelFile, setModelFile, modelUrl, elements, loaded, load, partOf, modelInfo, selection, select, hiddenParts, togglePart]);
  return (
    <Ctx.Provider value={value}>
      <HoverCtx.Provider value={hover}>{children}</HoverCtx.Provider>
    </Ctx.Provider>
  );
}

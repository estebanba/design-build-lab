import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../api";
import type { Element } from "../types";
import { useBuild } from "./build";
import { parseHash, useProject } from "./project";
import { read, write } from "./storage";

/** Properties of one element read from the IFC (viewer): group name to property to value. */
export type ElementInfo = Record<string, Record<string, string>>;
export type ModelInfo = (guid: string) => Promise<ElementInfo | null>;

/** The model on show and the links between the views: which elements exist, which are selected, hovered or
 * hidden. A parametric project's model comes from the build; a model project's from its IFC file. */
export interface ModelState {
  modelFile: string | null;
  setModelFile: (f: string) => void;
  modelUrl: string | null;
  elements: Element[];
  setModelElements: (els: Element[]) => void;
  /** GlobalId to sub-project id */
  partOf: Map<string, string>;
  /** reads one element's properties from the loaded model; null while none is loaded */
  modelInfo: ModelInfo | null;
  setModelInfo: (f: ModelInfo | null) => void;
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
  const [modelFile, setModelFileState] = useState<string | null>(null);
  const [modelElements, setModelElements] = useState<Element[]>([]);
  const [modelInfo, setModelInfoState] = useState<ModelInfo | null>(null);
  const setModelInfo = useCallback((f: ModelInfo | null) => setModelInfoState(() => f), []);
  const [selection, setSelection] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [hiddenParts, setHiddenParts] = useState<string[]>([]);
  const pendingSelect = useRef<string[]>(parseHash().select);

  useEffect(() => {
    setSelection([]);
    setHover(null);
    setModelElements([]);
    if (!project) return;
    setHiddenParts(read(`workbench.hidden.${project.id}`, []));
    setModelFileState(read(`workbench.model.${project.id}`, project.models[0]?.file ?? null));
  }, [project]);

  // a selection asked for in the address arrives with the project or later (#/<project>?select=…)
  useEffect(() => {
    const onHash = () => {
      const { select } = parseHash();
      if (select.length) pendingSelect.current = select;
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
    setModelFileState(f);
    setSelection([]);
    setModelElements([]);
    if (project) write(`workbench.model.${project.id}`, f);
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
  const elements = useMemo(
    () => (project?.parametric ? (result?.elements ?? NONE) : modelElements),
    [project, result, modelElements],
  );
  const partOf = useMemo(() => new Map(elements.filter((e) => e.part).map((e) => [e.guid, e.part as string])), [elements]);

  // a selection asked for in the address: applied once the elements are known
  useEffect(() => {
    const want = pendingSelect.current;
    if (!want.length || !elements.length) return;
    const known = new Set(elements.map((e) => e.guid));
    pendingSelect.current = [];
    setSelection(want.filter((g) => known.has(g)));
  }, [elements]);

  const value = useMemo(() => ({
    modelFile, setModelFile, modelUrl, elements, setModelElements, partOf, modelInfo, setModelInfo, selection, select,
    setHover, hiddenParts, togglePart,
  }), [modelFile, setModelFile, modelUrl, elements, partOf, modelInfo, setModelInfo, selection, select, hiddenParts, togglePart]);
  return (
    <Ctx.Provider value={value}>
      <HoverCtx.Provider value={hover}>{children}</HoverCtx.Provider>
    </Ctx.Provider>
  );
}

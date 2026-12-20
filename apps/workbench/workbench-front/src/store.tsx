import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DockviewApi } from "dockview-react";
import { api, ApiError, type BlenderStatus } from "./api";
import type { BuildResult, CompareItem, Description, Element, Project, Values, Variant } from "./types";

/** Properties of one element read from the IFC (viewer): group name to property to value. */
export type ElementInfo = Record<string, Record<string, string>>;

export type Theme = "light" | "dark" | "system";
export type ModelInfo = (guid: string) => Promise<ElementInfo | null>;

interface Store {
  projects: Project[] | null;
  projectsError: string | null;
  project: Project | null;
  openProject: (id: string) => void;
  description: Description | null;
  values: Values;
  setValue: (key: string, v: number | string) => void;
  resetValues: () => void;
  result: BuildResult | null;
  building: boolean;
  buildError: string | null;
  rebuild: () => void;
  modelFile: string | null;
  setModelFile: (f: string) => void;
  modelUrl: string | null;
  elements: Element[];
  setModelElements: (els: Element[]) => void;
  selection: string[];
  select: (ids: string[], additive?: boolean) => void;
  /** the element under the pointer: read it with useHover(), so a hover change doesn't re-render the app */
  setHover: (id: string | null) => void;
  /** reads one element's properties from the loaded model; null while none is loaded */
  modelInfo: ModelInfo | null;
  setModelInfo: (f: ModelInfo | null) => void;
  /** the workspace's dock, once it is ready */
  dock: DockviewApi | null;
  setDock: (api: DockviewApi | null) => void;
  viewRef: React.MutableRefObject<{ fit: () => void } | null>;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** the side panels: left (inputs, elements) and right (properties), shown or hidden */
  sides: { left: boolean; right: boolean };
  toggleSide: (side: "left" | "right") => void;
  /** sub-projects hidden in the 3D view and the drawings */
  hiddenParts: string[];
  togglePart: (id: string) => void;
  /** GlobalId to sub-project id */
  partOf: Map<string, string>;
  /** a Tools page (#/tools/<id>) instead of a project */
  tool: string | null;
  openTool: (id: string | null) => void;
  /** Blender's MCP add-on server, polled every few seconds */
  blender: BlenderStatus | null;
  /** the project's saved variants (projects/<id>/variants/), and where the inputs came from */
  variants: Variant[];
  variantsError: string | null;
  current: { id: string; v: number } | null;
  /** the values with every input present: unknown keys dropped, missing ones at their default */
  complete: (v: Values) => Values;
  /** put values into the inputs; `from` names the variant version they came from (null: none) */
  loadValues: (v: Values, from: { id: string; v: number } | null) => void;
  saveVersion: (message: string) => Promise<void>;
  saveVariant: (name: string, message: string) => Promise<void>;
  removeVariant: (id: string) => Promise<void>;
  /** what the Compare view shows, one column each */
  compare: CompareItem[];
  setCompare: (items: CompareItem[]) => void;
}

const Ctx = createContext<Store | null>(null);
const HoverCtx = createContext<string | null>(null);

/** Below this window width the rail collapses and Properties starts hidden, so the tiles keep their room. */
export const NARROW = "(max-width: 1279px)";

/** Whether a media query matches, live. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [query]);
  return on;
}

/** The element under the pointer, in its own context: only the views that show it re-render. */
export const useHover = () => useContext(HoverCtx);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

const read = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: nothing kept */
  }
};

/** The address: #/<project>, optionally ?select=<GlobalId>,<GlobalId> (selects those elements once the
 * model is loaded; how another tool, such as ids-review, points at elements). */
const parseHash = () => {
  const [id, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  if (id.startsWith("tools/")) return { id: null, tool: id.slice(6), select: [] as string[] };
  const sel = new URLSearchParams(query).get("select");
  return { id: decodeURIComponent(id) || null, tool: null as string | null, select: sel ? sel.split(",").map((s) => s.trim()).filter(Boolean) : [] };
};
const fromHash = () => parseHash().id;
const NONE: Element[] = [];

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(fromHash() ?? read("workbench.project", null));
  const [tool, setTool] = useState<string | null>(parseHash().tool);
  const [blender, setBlender] = useState<BlenderStatus | null>(null);
  useEffect(() => {
    let live = true;
    const poll = () => api.blenderStatus().then((s) => live && setBlender(s), () => live && setBlender(null));
    poll();
    const t = window.setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, []);
  const [description, setDescription] = useState<Description | null>(null);
  const [values, setValues] = useState<Values>({});
  // the project the description and values were loaded for: on a switch, the render that sees the new
  // project still holds the old values, which must not be built or saved under the new project's name
  const [valuesFor, setValuesFor] = useState<string | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [variantsError, setVariantsError] = useState<string | null>(null);
  const [current, setCurrent] = useState<{ id: string; v: number } | null>(null);
  const [compare, setCompare] = useState<CompareItem[]>([]);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildTick, setBuildTick] = useState(0);
  const [modelFile, setModelFileState] = useState<string | null>(null);
  const [modelElements, setModelElements] = useState<Element[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>(read("workbench.theme.choice", "system"));
  const [savedSides, setSides] = useState<{ left: boolean; right: boolean }>(read("workbench.sides", { left: true, right: true }));
  // a narrow window starts with Properties hidden; opening it there is not saved, so the wide layout returns
  const narrow = useMedia(NARROW);
  const [narrowRight, setNarrowRight] = useState(false);
  useEffect(() => setNarrowRight(false), [narrow]);
  const sides = useMemo(() => (narrow ? { ...savedSides, right: narrowRight } : savedSides), [narrow, savedSides, narrowRight]);
  const toggleSide = useCallback((side: "left" | "right") => {
    if (narrow && side === "right") return setNarrowRight((r) => !r);
    setSides((s) => {
      const next = { ...s, [side]: !s[side] };
      write("workbench.sides", next);
      return next;
    });
  }, [narrow]);
  const [hiddenParts, setHiddenParts] = useState<string[]>([]);
  const togglePart = useCallback((id: string) => {
    setHiddenParts((h) => {
      const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
      if (projectIdRef.current) write(`workbench.hidden.${projectIdRef.current}`, next);
      return next;
    });
  }, []);
  const projectIdRef = useRef<string | null>(null);
  const [modelInfo, setModelInfoState] = useState<ModelInfo | null>(null);
  const setModelInfo = useCallback((f: ModelInfo | null) => setModelInfoState(() => f), []);
  const [dock, setDock] = useState<DockviewApi | null>(null);
  const pendingSelect = useRef<string[]>(parseHash().select);
  const viewRef = useRef<{ fit: () => void } | null>(null);

  useEffect(() => {
    api.projects().then(setProjects, (e: ApiError) => setProjectsError(e.message));
  }, []);

  const project = useMemo(() => projects?.find((p) => p.id === projectId) ?? null, [projects, projectId]);

  // the first project when none is chosen (or the remembered one is gone)
  useEffect(() => {
    if (projects?.length && !project) setProjectId(projects.find((p) => p.parametric)?.id ?? projects[0].id);
  }, [projects, project]);

  useEffect(() => {
    const onHash = () => {
      const { id, tool: t, select } = parseHash();
      if (select.length) pendingSelect.current = select;
      setTool(t);
      if (id) setProjectId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // opening a project: its inputs (parametric) or its first model (viewer only)
  useEffect(() => {
    setDescription(null);
    setValuesFor(null);
    setVariants([]);
    setVariantsError(null);
    setCurrent(read(`workbench.variant.${project?.id}`, null));
    setCompare([]);
    setResult(null);
    setBuildError(null);
    setBuilding(false);
    setSelection([]);
    setHover(null);
    setModelElements([]);
    if (!project) return;
    write("workbench.project", project.id);
    projectIdRef.current = project.id;
    setHiddenParts(read(`workbench.hidden.${project.id}`, []));
    if (!parseHash().tool && fromHash() !== project.id) history.replaceState(null, "", `#/${project.id}`);
    setModelFileState(read(`workbench.model.${project.id}`, project.models[0]?.file ?? null));
    if (!project.parametric) return;
    let live = true;
    api.variants(project.id).then((v) => live && setVariants(v), (e: ApiError) => live && setVariantsError(e.message));
    api.describe(project.id).then(
      (d) => {
        if (!live) return;
        const defaults = Object.fromEntries(d.params.map((p) => [p.key, p.default]));
        const saved = read<Values>(`workbench.values.${project.id}`, {});
        const known = Object.fromEntries(Object.entries(saved).filter(([k]) => k in defaults));
        setDescription(d);
        setValues({ ...defaults, ...known });
        setValuesFor(project.id);
      },
      (e: ApiError) => live && setBuildError(e.message),
    );
    return () => {
      live = false;
    };
  }, [project]);

  // build on every change, 300 ms after the last keystroke; a newer build cancels the older one
  useEffect(() => {
    if (!project?.parametric || !description || valuesFor !== project.id) return;
    write(`workbench.values.${project.id}`, values);
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      setBuilding(true);
      api.build(project.id, values, ctl.signal).then(
        (r) => {
          setResult(r);
          setBuildError(null);
          setBuilding(false);
        },
        (e: ApiError) => {
          if ((e as Error).name === "AbortError") return;
          setBuildError(e.detail ? `${e.message}: ${e.detail.split("\n").pop()}` : e.message);
          setBuilding(false);
        },
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      ctl.abort();
      setBuilding(false); // the next build, if any, sets it again
    };
  }, [project, description, values, valuesFor, buildTick]);

  const openProject = useCallback((id: string) => {
    setTool(null);
    if (location.hash.startsWith("#/tools/")) history.pushState(null, "", `#/${id}`);
    if (id !== projectId) setProjectId(id);
  }, [projectId]);
  const openTool = useCallback((id: string | null) => {
    setTool(id);
    history.pushState(null, "", id ? `#/tools/${id}` : `#/${projectId ?? ""}`);
  }, [projectId]);

  const setValue = useCallback((key: string, v: number | string) => setValues((s) => ({ ...s, [key]: v })), []);
  const markCurrent = useCallback((c: { id: string; v: number } | null) => {
    setCurrent(c);
    if (projectIdRef.current) write(`workbench.variant.${projectIdRef.current}`, c);
  }, []);
  const resetValues = useCallback(() => {
    if (description) setValues(Object.fromEntries(description.params.map((p) => [p.key, p.default])));
    markCurrent(null);
  }, [description, markCurrent]);
  const complete = useCallback((v: Values): Values => {
    if (!description) return v;
    return Object.fromEntries(description.params.map((p) => [p.key, p.key in v ? v[p.key] : p.default]));
  }, [description]);
  const loadValues = useCallback((v: Values, from: { id: string; v: number } | null) => {
    setValues(complete(v));
    markCurrent(from);
  }, [complete, markCurrent]);
  const saveVersion = useCallback(async (message: string) => {
    if (!project || !current) return;
    const updated = await api.saveVersion(project.id, current.id, { message, values });
    setVariants((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    markCurrent({ id: updated.id, v: updated.versions[updated.versions.length - 1].v });
  }, [project, current, values, markCurrent]);
  const saveVariant = useCallback(async (name: string, message: string) => {
    if (!project) return;
    const made = await api.createVariant(project.id, { name, message, values });
    setVariants((list) => [...list, made].sort((a, b) => a.name.localeCompare(b.name)));
    markCurrent({ id: made.id, v: 1 });
  }, [project, values, markCurrent]);
  const removeVariant = useCallback(async (id: string) => {
    if (!project) return;
    await api.deleteVariant(project.id, id);
    setVariants((list) => list.filter((x) => x.id !== id));
    if (current?.id === id) markCurrent(null);
  }, [project, current, markCurrent]);
  const rebuild = useCallback(() => setBuildTick((t) => t + 1), []);

  const setModelFile = useCallback(
    (f: string) => {
      setModelFileState(f);
      setSelection([]);
      setModelElements([]);
      if (project) write(`workbench.model.${project.id}`, f);
    },
    [project],
  );

  const select = useCallback((ids: string[], additive = false) => {
    setSelection((cur) => {
      if (!additive) return ids;
      const set = new Set(cur);
      const allIn = ids.every((i) => set.has(i));
      ids.forEach((i) => (allIn ? set.delete(i) : set.add(i)));
      return [...set];
    });
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    write("workbench.theme.choice", t);
    if (t === "system") {
      delete document.documentElement.dataset.theme;
      localStorage.removeItem("workbench.theme");
    } else {
      document.documentElement.dataset.theme = t;
      localStorage.setItem("workbench.theme", t);
    }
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

  const value: Store = useMemo(() => ({
    projects, projectsError, project, openProject, description, values, setValue, resetValues, result, building,
    buildError, rebuild, modelFile, setModelFile, modelUrl, elements, setModelElements, selection, select,
    setHover, modelInfo, setModelInfo, dock, setDock, viewRef, theme, setTheme, sides, toggleSide, hiddenParts,
    togglePart, partOf, tool, openTool, blender, variants, variantsError, current, complete, loadValues, saveVersion,
    saveVariant, removeVariant, compare, setCompare,
  }), [
    projects, projectsError, project, openProject, description, values, setValue, resetValues, result, building,
    buildError, rebuild, modelFile, setModelFile, modelUrl, elements, selection, select, modelInfo, setModelInfo,
    dock, theme, setTheme, sides, toggleSide, hiddenParts, togglePart, partOf, tool, openTool, blender, variants,
    variantsError, current, complete, loadValues, saveVersion, saveVariant, removeVariant, compare,
  ]);
  return (
    <Ctx.Provider value={value}>
      <HoverCtx.Provider value={hover}>{children}</HoverCtx.Provider>
    </Ctx.Provider>
  );
}

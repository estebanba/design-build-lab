import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DockviewApi } from "dockview-react";
import { api, ApiError } from "./api";
import type { BuildResult, Description, Element, Project, Values } from "./types";

/** Properties of one element read from the IFC (viewer): group name to property to value. */
export type ElementInfo = Record<string, Record<string, string>>;

export type Theme = "light" | "dark" | "system";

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
  hover: string | null;
  setHover: (id: string | null) => void;
  infoRef: React.MutableRefObject<((guid: string) => Promise<ElementInfo | null>) | null>;
  dockRef: React.MutableRefObject<DockviewApi | null>;
  viewRef: React.MutableRefObject<{ fit: () => void } | null>;
  theme: Theme;
  setTheme: (t: Theme) => void;
}

const Ctx = createContext<Store | null>(null);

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
  const sel = new URLSearchParams(query).get("select");
  return { id: decodeURIComponent(id) || null, select: sel ? sel.split(",").map((s) => s.trim()).filter(Boolean) : [] };
};
const fromHash = () => parseHash().id;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(fromHash() ?? read("workbench.project", null));
  const [description, setDescription] = useState<Description | null>(null);
  const [values, setValues] = useState<Values>({});
  const [result, setResult] = useState<BuildResult | null>(null);
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildTick, setBuildTick] = useState(0);
  const [modelFile, setModelFileState] = useState<string | null>(null);
  const [modelElements, setModelElements] = useState<Element[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>(read("workbench.theme.choice", "system"));
  const infoRef = useRef<((guid: string) => Promise<ElementInfo | null>) | null>(null);
  const dockRef = useRef<DockviewApi | null>(null);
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
      const { id, select } = parseHash();
      if (select.length) pendingSelect.current = select;
      if (id) setProjectId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // opening a project: its inputs (parametric) or its first model (viewer only)
  useEffect(() => {
    setDescription(null);
    setResult(null);
    setBuildError(null);
    setSelection([]);
    setHover(null);
    setModelElements([]);
    if (!project) return;
    write("workbench.project", project.id);
    if (fromHash() !== project.id) history.replaceState(null, "", `#/${project.id}`);
    setModelFileState(read(`workbench.model.${project.id}`, project.models[0]?.file ?? null));
    if (!project.parametric) return;
    let live = true;
    api.describe(project.id).then(
      (d) => {
        if (!live) return;
        const defaults = Object.fromEntries(d.params.map((p) => [p.key, p.default]));
        const saved = read<Values>(`workbench.values.${project.id}`, {});
        const known = Object.fromEntries(Object.entries(saved).filter(([k]) => k in defaults));
        setDescription(d);
        setValues({ ...defaults, ...known });
      },
      (e: ApiError) => live && setBuildError(e.message),
    );
    return () => {
      live = false;
    };
  }, [project]);

  // build on every change, 300 ms after the last keystroke; a newer build cancels the older one
  useEffect(() => {
    if (!project?.parametric || !description) return;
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
    };
  }, [project, description, values, buildTick]);

  const openProject = useCallback((id: string) => {
    if (id !== projectId) setProjectId(id);
  }, [projectId]);

  const setValue = useCallback((key: string, v: number | string) => setValues((s) => ({ ...s, [key]: v })), []);
  const resetValues = useCallback(() => {
    if (description) setValues(Object.fromEntries(description.params.map((p) => [p.key, p.default])));
  }, [description]);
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
  const elements = project?.parametric ? (result?.elements ?? []) : modelElements;

  // a selection asked for in the address: applied once the elements are known
  useEffect(() => {
    const want = pendingSelect.current;
    if (!want.length || !elements.length) return;
    const known = new Set(elements.map((e) => e.guid));
    pendingSelect.current = [];
    setSelection(want.filter((g) => known.has(g)));
  }, [elements]);

  const value: Store = {
    projects, projectsError, project, openProject, description, values, setValue, resetValues, result, building,
    buildError, rebuild, modelFile, setModelFile, modelUrl, elements, setModelElements, selection, select, hover,
    setHover, infoRef, dockRef, viewRef, theme, setTheme,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

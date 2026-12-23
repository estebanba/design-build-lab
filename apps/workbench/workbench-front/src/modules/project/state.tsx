import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../../core/api";
import type { Project } from "../../core/types";
import { read, write } from "../../core/storage";

/** The address: #/<project>, optionally ?select=<GlobalId>,<GlobalId> (selects those elements once the
 * model is loaded; how another tool, such as ids-review, points at elements), or #/tools/<id>. */
export const parseHash = () => {
  const [id, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  if (id.startsWith("tools/")) return { id: null, tool: id.slice(6), select: [] as string[], model: null as string | null };
  const q = new URLSearchParams(query);
  const sel = q.get("select");
  return {
    id: decodeURIComponent(id) || null, tool: null as string | null,
    select: sel ? sel.split(",").map((s) => s.trim()).filter(Boolean) : [],
    /** which of the project's model files to show (#/<project>?model=<file>&select=…, as ids-review links) */
    model: q.get("model"),
  };
};

/** Which project (or Tools page) is open, from the list the back end knows. */
export interface ProjectState {
  projects: Project[] | null;
  projectsError: string | null;
  project: Project | null;
  openProject: (id: string) => void;
  /** a Tools page (#/tools/<id>) instead of a project */
  tool: string | null;
  openTool: (id: string | null) => void;
}

const Ctx = createContext<ProjectState | null>(null);

export function useProject(): ProjectState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useProject outside ProjectProvider");
  return s;
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(parseHash().id ?? read("workbench.project", null));
  const [tool, setTool] = useState<string | null>(parseHash().tool);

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
      const { id, tool: t } = parseHash();
      setTool(t);
      if (id) setProjectId(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!project) return;
    write("workbench.project", project.id);
    if (!parseHash().tool && parseHash().id !== project.id) history.replaceState(null, "", `#/${project.id}`);
  }, [project]);

  const openProject = useCallback((id: string) => {
    setTool(null);
    if (location.hash.startsWith("#/tools/") || id !== projectId) history.pushState(null, "", `#/${id}`);
    if (id !== projectId) setProjectId(id);
  }, [projectId]);
  const openTool = useCallback((id: string | null) => {
    setTool(id);
    history.pushState(null, "", id ? `#/tools/${id}` : `#/${projectId ?? ""}`);
  }, [projectId]);

  const value = useMemo(
    () => ({ projects, projectsError, project, openProject, tool, openTool }),
    [projects, projectsError, project, openProject, tool, openTool],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

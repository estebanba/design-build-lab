import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DockviewApi } from "dockview-react";
import type { ViewDef } from "../core/types";
import { useProject } from "../modules/project/state";
import { forget } from "../core/storage";

/** The workspace as commands (review of 2026-12-21, migration step 2): panels ask for a view, the layout to be
 * reset or the 3D view to fit, and never touch dockview. Only the Workspace component attaches the dock. */
export interface WorkspaceState {
  /** the dock is attached (a project is open and laid out) */
  ready: boolean;
  /** opens a view, or brings it to the front when it is open */
  show: (v: ViewDef) => void;
  isOpen: (id: string) => boolean;
  /** the starting layout for these views; the saved one is forgotten */
  reset: (views: ViewDef[]) => void;
  /** the arrangement as data and back, for Reset layout's undo */
  snapshot: () => object | null;
  restore: (s: object) => void;
  /** called on every layout change; returns the unsubscribe */
  onChange: (f: () => void) => () => void;
  /** fit the 3D view to what it shows; the 3D view registers how */
  fit3d: () => void;
  /** a maximized tile goes back to its place; false when none was maximized */
  restoreTiles: () => boolean;
  registerFit: (f: (() => void) | null) => void;
  /** for the Workspace component only */
  attach: (api: DockviewApi | null) => void;
  /** what the centre shows: the design's views (the dock) or Compare, which takes the whole centre */
  mode: "design" | "compare";
  setMode: (m: "design" | "compare") => void;
}

const Ctx = createContext<WorkspaceState | null>(null);

export function useWorkspace(): WorkspaceState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useWorkspace outside WorkspaceProvider");
  return s;
}

const LAYOUT_VERSION = 6; // 2: side panels; 3: sub-projects and images; 4: one Drawings and one Sheets view, the stage and a strip; 5: Compare is a mode, not a tab; 6: model projects have drawings
export const layoutKey = (id: string) => `workbench.layout.${id}.v${LAYOUT_VERSION}`;

const add = (api: DockviewApi, v: ViewDef, position?: Parameters<DockviewApi["addPanel"]>[0]["position"], size?: { initialWidth?: number; initialHeight?: number }) =>
  api.addPanel({ id: v.id, component: v.component, title: v.title, params: v.params, position, ...size });

/** The starting layout: the 3D view and the drawings side by side (the stage), the tables and the checks in a
 * strip below them. Compare is not opened until asked for. Drag a tab to split further; the full-screen button
 * in a tile's tab bar fills the workspace with it. */
export function defaultLayout(api: DockviewApi, views: ViewDef[]) {
  api.clear();
  const of = (k: ViewDef["component"]) => views.find((v) => v.component === k);
  const viewer = of("viewer");
  if (!viewer) return;
  const v = add(api, viewer);
  const drawings = of("drawings");
  if (drawings) add(api, drawings, { referencePanel: v, direction: "right" }, { initialWidth: api.width ? Math.round(api.width * 0.42) : 420 });
  const strip = [of("sheets"), of("checks")].filter((x): x is ViewDef => !!x);
  if (strip.length) {
    const first = add(api, strip[0], { direction: "below" }, { initialHeight: api.height ? Math.round(api.height * 0.34) : 260 });
    strip.slice(1).forEach((r) => add(api, r, { referencePanel: first, direction: "within" }));
    first.api.setActive();
  }
  v.api.setActive();
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const [dock, setDock] = useState<DockviewApi | null>(null);
  const fit = useRef<(() => void) | null>(null);
  const [mode, setModeState] = useState<"design" | "compare">("design");
  const setMode = useCallback((m: "design" | "compare") => setModeState(m), []);
  useEffect(() => setModeState("design"), [project]);
  // the dock is attached by the Workspace's ProjectDock (keyed by project) and detached when it unmounts

  const show = useCallback((v: ViewDef) => {
    if (!dock) return;
    const open = dock.getPanel(v.id);
    if (open) open.api.setActive();
    else add(dock, v);
  }, [dock]);
  const isOpen = useCallback((id: string) => !!dock?.getPanel(id), [dock]);
  const reset = useCallback((views: ViewDef[]) => {
    if (!dock || !project) return;
    forget(layoutKey(project.id));
    defaultLayout(dock, views);
  }, [dock, project]);
  const snapshot = useCallback(() => dock?.toJSON() ?? null, [dock]);
  const restore = useCallback((s: object) => dock?.fromJSON(s as never), [dock]);
  const onChange = useCallback((f: () => void) => {
    if (!dock) return () => {};
    const d = dock.onDidLayoutChange(f);
    return () => {
      try {
        d.dispose();
      } catch {
        /* the dock went first */
      }
    };
  }, [dock]);
  const fit3d = useCallback(() => fit.current?.(), []);
  const registerFit = useCallback((f: (() => void) | null) => {
    fit.current = f;
  }, []);

  const restoreTiles = useCallback(() => {
    if (!dock?.hasMaximizedGroup()) return false;
    dock.exitMaximizedGroup();
    return true;
  }, [dock]);

  const value = useMemo(() => ({
    ready: !!dock, show, isOpen, reset, snapshot, restore, onChange, fit3d, restoreTiles, registerFit, attach: setDock, mode, setMode,
  }), [dock, show, isOpen, reset, snapshot, restore, onChange, fit3d, restoreTiles, registerFit, mode, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

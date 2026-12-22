import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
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
  registerFit: (f: (() => void) | null) => void;
  /** for the Workspace component only */
  attach: (api: DockviewApi | null) => void;
}

const Ctx = createContext<WorkspaceState | null>(null);

export function useWorkspace(): WorkspaceState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useWorkspace outside WorkspaceProvider");
  return s;
}

const LAYOUT_VERSION = 3; // 2: inputs, elements and properties in the side panels; 3: sub-projects and images
export const layoutKey = (id: string) => `workbench.layout.${id}.v${LAYOUT_VERSION}`;

const add = (api: DockviewApi, v: ViewDef, position?: Parameters<DockviewApi["addPanel"]>[0]["position"], size?: { initialWidth?: number; initialHeight?: number }) =>
  api.addPanel({ id: v.id, component: v.component, title: v.title, params: v.params, position, ...size });

/** Two tiles to start with: the 3D view, and beside it the drawings, tables and Checks as tabs.
 * Drag a tab to split further; the full-screen button in a tile's tab bar fills the workspace with it. */
export function defaultLayout(api: DockviewApi, views: ViewDef[]) {
  api.clear();
  const [viewer, ...rest] = views;
  if (!viewer) return;
  const v = add(api, viewer);
  if (rest.length) {
    const width = api.width ? Math.round(api.width * 0.48) : 560;
    const first = add(api, rest[0], { referencePanel: v, direction: "right" }, { initialWidth: width });
    rest.slice(1).forEach((r) => add(api, r, { referencePanel: first, direction: "within" }));
    first.api.setActive();
  }
  v.api.setActive();
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const [dock, setDock] = useState<DockviewApi | null>(null);
  const fit = useRef<(() => void) | null>(null);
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

  const value = useMemo(() => ({
    ready: !!dock, show, isOpen, reset, snapshot, restore, onChange, fit3d, registerFit, attach: setDock,
  }), [dock, show, isOpen, reset, snapshot, restore, onChange, fit3d, registerFit]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { Handle, Param } from "../../core/types";
import { useBuild } from "../build/state";
import { useDesign } from "../design/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";
import { readout } from "./edit";

/** A drag under way, or just released: the input, its value before and now, and the view it happens in. */
export interface Preview {
  handle: Handle;
  param: Param | undefined;
  from: number;
  to: number;
  /** where the drag happens ("3d", "drawing:elevation"): that view shows the readout */
  source: string;
  /** released and handed to the inputs: shown until the rebuilt model is in */
  committed: boolean;
}

/** The preview lives outside React: a drag changes it on every pointer move, and the views apply it to the SVG
 * or the 3D meshes directly. Components that show it (the readout) subscribe with usePreview(). */
class PreviewStore {
  private value: Preview | null = null;
  private listeners = new Set<() => void>();
  get = () => this.value;
  set = (v: Preview | null) => {
    this.value = v;
    this.listeners.forEach((f) => f());
  };
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
}

export interface EditState {
  store: PreviewStore;
  /** start dragging an input's grip */
  begin: (handle: Handle, source: string) => void;
  /** the value the drag has reached */
  update: (to: number) => void;
  /** release: the value goes into the inputs (one undo step) and the build follows */
  commit: () => void;
  /** Escape, or a drag that ended where it began */
  cancel: () => void;
  /** a step with the keys (Alt and an arrow): straight into the inputs */
  nudge: (handle: Handle, to: number) => void;
}

const Ctx = createContext<EditState | null>(null);

export function useEdit(): EditState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useEdit outside EditProvider");
  return s;
}

export function usePreview(): Preview | null {
  const { store } = useEdit();
  return useSyncExternalStore(store.subscribe, store.get);
}

/** Editing in the views: dragging an element changes the input it stands for (lab.workbench.handles). While
 * the drag is under way every view previews it; on release the value is set like a typed one. */
export function EditProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const { values, description, setValue } = useDesign();
  const { buildError } = useBuild();
  const { loaded } = useModel();
  const store = useRef(new PreviewStore()).current;
  const ref = useRef({ values, description, setValue });
  ref.current = { values, description, setValue };

  // a released drag is previewed until its model is in, or its build failed (the error says why)
  useEffect(() => {
    if (store.get()?.committed) store.set(null);
  }, [loaded, buildError, store]);
  useEffect(() => store.set(null), [project, store]);

  const value = useMemo<EditState>(() => ({
    store,
    begin: (handle, source) => {
      const { values: v, description: d } = ref.current;
      const from = Number(v[handle.param]);
      store.set({ handle, param: d?.params.find((p) => p.key === handle.param), from, to: from, source, committed: false });
    },
    update: (to) => {
      const p = store.get();
      if (p && !p.committed && p.to !== to) store.set({ ...p, to });
    },
    commit: () => {
      const p = store.get();
      if (!p || p.committed) return;
      if (p.to === p.from) return store.set(null);
      store.set({ ...p, committed: true });
      ref.current.setValue(p.handle.param, p.to, p.handle.label);
    },
    cancel: () => {
      if (!store.get()?.committed) store.set(null);
    },
    nudge: (handle, to) => {
      ref.current.setValue(handle.param, to, handle.label);
    },
  }), [store]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The value under way, at the top left of the view the drag happens in. */
export function EditReadout({ source }: { source: string }) {
  const p = usePreview();
  if (!p || p.source !== source) return null;
  return (
    <p className={`edit-readout${p.committed ? " committed" : ""}`} role="status">
      {readout(p.handle.label, p.from, p.to, p.param?.unit ?? "")}
      {!p.committed && <span className="edit-hint"> · Esc cancels</span>}
    </p>
  );
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type BlenderStatus } from "../../core/api";

/** Blender's MCP add-on server, polled every 5 seconds, but only while something on screen shows its status
 * (the Model menu, the expanded rail, a Tools page): useBlender(true) asks for it, and the poll stops when no
 * one asks. */
const Ctx = createContext<{ status: BlenderStatus | null; want: () => () => void } | null>(null);

export function useBlender(active = true): BlenderStatus | null {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBlender outside BlenderProvider");
  const { want } = c;
  useEffect(() => (active ? want() : undefined), [active, want]);
  return c.status;
}

export function BlenderProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<BlenderStatus | null>(null);
  const [watchers, setWatchers] = useState(0);
  const want = useCallback(() => {
    setWatchers((n) => n + 1);
    return () => setWatchers((n) => n - 1);
  }, []);
  const watched = watchers > 0;
  useEffect(() => {
    if (!watched) return;
    let live = true;
    // only a change re-renders (review P6)
    const keep = (s: BlenderStatus | null) => live && setStatus((old) => (JSON.stringify(old) === JSON.stringify(s) ? old : s));
    const poll = () => api.blenderStatus().then(keep, () => keep(null));
    poll();
    const t = window.setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, [watched]);
  const value = useMemo(() => ({ status, want }), [status, want]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

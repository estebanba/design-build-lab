import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type BlenderStatus } from "../../core/api";

/** Blender's MCP add-on server, polled every 5 seconds while the page is visible. */
const BlenderCtx = createContext<BlenderStatus | null>(null);
export const useBlender = () => useContext(BlenderCtx);

export function BlenderProvider({ children }: { children: ReactNode }) {
  const [blender, setBlender] = useState<BlenderStatus | null>(null);
  useEffect(() => {
    let live = true;
    // only a change re-renders (review P6)
    const keep = (s: BlenderStatus | null) => live && setBlender((old) => (JSON.stringify(old) === JSON.stringify(s) ? old : s));
    const poll = () => api.blenderStatus().then(keep, () => keep(null));
    poll();
    const t = window.setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, []);
  return <BlenderCtx.Provider value={blender}>{children}</BlenderCtx.Provider>;
}

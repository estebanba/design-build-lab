import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CompareItem, ViewDef } from "../../core/types";
import { useProject } from "../project/state";
import { useWorkspace } from "../../app/commands";

export const COMPARE_VIEW: ViewDef = { id: "compare", title: "Compare", component: "compare" };

/** What the Compare view shows, one column each. */
export interface CompareState {
  compare: CompareItem[];
  setCompare: (items: CompareItem[]) => void;
  /** compare these and bring the Compare view to the front */
  openCompare: (items: CompareItem[]) => void;
}

const Ctx = createContext<CompareState | null>(null);

export function useCompare(): CompareState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useCompare outside CompareProvider");
  return s;
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const { show } = useWorkspace();
  const [compare, setCompare] = useState<CompareItem[]>([]);
  useEffect(() => setCompare([]), [project]);
  const openCompare = useCallback((items: CompareItem[]) => {
    setCompare(items);
    show(COMPARE_VIEW);
  }, [show]);
  const value = useMemo(() => ({ compare, setCompare, openCompare }), [compare, openCompare]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

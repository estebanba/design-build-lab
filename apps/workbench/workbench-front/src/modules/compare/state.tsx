import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CompareItem } from "../../core/types";
import { useProject } from "../project/state";
import { useWorkspace } from "../../app/commands";


/** What the Compare view shows, one column each. */
export interface CompareState {
  compare: CompareItem[];
  setCompare: (items: CompareItem[]) => void;
  /** compare these: Compare takes the centre (a mode, not a tab) */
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
  const { setMode } = useWorkspace();
  const [compare, setCompare] = useState<CompareItem[]>([]);
  useEffect(() => setCompare([]), [project]);
  const openCompare = useCallback((items: CompareItem[]) => {
    setCompare(items);
    setMode("compare");
  }, [setMode]);
  const value = useMemo(() => ({ compare, setCompare, openCompare }), [compare, openCompare]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

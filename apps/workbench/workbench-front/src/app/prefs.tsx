import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { forget, read, write } from "../core/storage";

export type Theme = "light" | "dark" | "system";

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

/** Preferences of the frame, not of a project: the theme and which side panels are shown. */
export interface Prefs {
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** the side panels: left (inputs, elements) and right (properties), shown or hidden */
  sides: { left: boolean; right: boolean };
  toggleSide: (side: "left" | "right") => void;
}

const Ctx = createContext<Prefs | null>(null);

export function usePrefs(): Prefs {
  const s = useContext(Ctx);
  if (!s) throw new Error("usePrefs outside PrefsProvider");
  return s;
}

export function PrefsProvider({ children }: { children: ReactNode }) {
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

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    write("workbench.theme.choice", t);
    // index.html reads "workbench.theme" as a plain string before the app starts (no flash of the wrong theme)
    if (t === "system") {
      delete document.documentElement.dataset.theme;
      forget("workbench.theme");
    } else {
      document.documentElement.dataset.theme = t;
      try {
        localStorage.setItem("workbench.theme", t);
      } catch {
        /* not kept */
      }
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme, sides, toggleSide }), [theme, setTheme, sides, toggleSide]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

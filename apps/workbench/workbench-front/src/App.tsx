import { useEffect } from "react";
import { useStore } from "./store";
import { Rail } from "./components/Rail";
import { Header } from "./components/Header";
import { Toolbar } from "./components/Toolbar";
import { Workspace } from "./components/Workspace";
import { StatusBar } from "./components/StatusBar";
import { DevPanel } from "./components/DevPanel";

/** One fixed frame the height of the window: the rail on the left; header, toolbar, workspace and status bar on the right. */
export function App() {
  const { select } = useStore();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "Escape" && !t.closest("input, select, textarea, [role=menu]")) select([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);
  return (
    <div className="app">
      <Rail />
      <main className="main">
        <Header />
        <Toolbar />
        <Workspace />
        <StatusBar />
      </main>
      {import.meta.env.DEV && <DevPanel />}
    </div>
  );
}

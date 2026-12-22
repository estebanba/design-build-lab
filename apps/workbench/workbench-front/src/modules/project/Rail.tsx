import { memo, useEffect, useState } from "react";
import { NARROW, type Theme, useMedia, usePrefs } from "../../app/prefs";
import { useBlender } from "../integrations/blender";
import { useProject } from "./state";
import { MoonIcon, RailIcon, SunIcon, SystemIcon } from "../../ui/icons";

const THEMES: { t: Theme; label: string; Icon: () => React.ReactElement }[] = [
  { t: "light", label: "Light", Icon: () => <SunIcon /> },
  { t: "dark", label: "Dark", Icon: () => <MoonIcon /> },
  { t: "system", label: "Follow the system", Icon: () => <SystemIcon /> },
];

/** The side rail: the app's name, the lab's projects, the theme and the version. */
/** A plain click opens in place; Cmd, Ctrl, Shift or a middle click keeps the browser's own behaviour. */
const plainClick = (e: React.MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
const initials = (title: string) => title.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0]!.toUpperCase()).join("");

export const Rail = memo(function Rail() {
  const { projects, projectsError, project, openProject, tool, openTool } = useProject();
  const { theme, setTheme } = usePrefs();
  // collapsed unless opened: inside a project the rail is a chooser, not a permanent column
  const saved = () => localStorage.getItem("workbench.rail") !== "open";
  const narrow = useMedia(NARROW);
  const [collapsed, setCollapsed] = useState(() => narrow || saved());
  const blender = useBlender(!collapsed);
  // a narrow window collapses the rail; widening it brings back the saved choice
  useEffect(() => setCollapsed(narrow || saved()), [narrow]);
  const toggle = () => {
    if (!narrow) localStorage.setItem("workbench.rail", collapsed ? "open" : "collapsed");
    setCollapsed(!collapsed);
  };
  const status = (p: { status?: string; models: unknown[] }) =>
    p.status || (p.models.length ? `${p.models.length} model${p.models.length === 1 ? "" : "s"}` : "no model");
  // the theme switch is one radio group: arrow keys move the choice, Tab enters and leaves it
  const onThemeKey = (e: React.KeyboardEvent) => {
    const i = THEMES.findIndex((x) => x.t === theme);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = THEMES[(i + step + THEMES.length) % THEMES.length];
    setTheme(next.t);
    (e.currentTarget.querySelector(`[data-theme-choice="${next.t}"]`) as HTMLElement | null)?.focus();
  };
  const groups = [
    { title: "Parametric", items: projects?.filter((p) => p.parametric) ?? [] },
    { title: "Models", items: projects?.filter((p) => !p.parametric) ?? [] },
  ];
  return (
    <aside className={`rail${collapsed ? " collapsed" : ""}`} aria-label="Projects">
      <div className="rail-head">
        {!collapsed && <span className="rail-name">workbench</span>}
        <button className="icon-button" onClick={toggle} data-tip={collapsed ? "Show the projects" : "Hide the projects"} aria-label={collapsed ? "Show the projects" : "Hide the projects"}>
          <RailIcon size={18} />
        </button>
      </div>
      {!collapsed && (
        <nav className="rail-projects">
          {projectsError && <p className="rail-note error">{projectsError}</p>}
          {!projects && !projectsError && <p className="rail-note">Loading projects…</p>}
          {groups.map((g) =>
            g.items.length ? (
              <section key={g.title}>
                <h2>{g.title}</h2>
                {g.items.map((p) => (
                  <a
                    key={p.id}
                    href={`#/${p.id}`}
                    className={`rail-item${p.id === project?.id && !tool ? " current" : ""}`}
                    aria-current={p.id === project?.id && !tool ? "page" : undefined}
                    onClick={(e) => {
                      if (!plainClick(e)) return;
                      e.preventDefault();
                      openProject(p.id);
                    }}
                  >
                    <span className="rail-title">{p.title}</span>
                    <span className="rail-status" title={status(p)}>{status(p)}</span>
                  </a>
                ))}
              </section>
            ) : null,
          )}
          <section>
            <h2>Tools</h2>
            {[
              { id: "blender", title: "Blender and Bonsai", status: blender?.reachable ? "connected" : "not running" },
              { id: "cadcraft", title: "CADCraft", status: "MCP bridge" },
            ].map((t) => (
              <a key={t.id} href={`#/tools/${t.id}`} className={`rail-item${tool === t.id ? " current" : ""}`} aria-current={tool === t.id ? "page" : undefined}
                onClick={(e) => { if (!plainClick(e)) return; e.preventDefault(); openTool(t.id); }}>
                <span className="rail-title">{t.title}</span>
                <span className="rail-status">{t.status}</span>
              </a>
            ))}
          </section>
        </nav>
      )}
      {collapsed && projects && (
        <nav className="rail-mini" aria-label="Projects">
          {projects.map((p) => (
            <a key={p.id} href={`#/${p.id}`} className={`rail-initial${p.id === project?.id && !tool ? " current" : ""}`}
              aria-current={p.id === project?.id && !tool ? "page" : undefined} aria-label={p.title} data-tip={p.title}
              onClick={(e) => { if (!plainClick(e)) return; e.preventDefault(); openProject(p.id); }}>
              {initials(p.title)}
            </a>
          ))}
        </nav>
      )}
      {!collapsed && (
        <div className="rail-foot">
          <div className="theme-switch" role="radiogroup" aria-label="Theme" onKeyDown={onThemeKey}>
            {THEMES.map(({ t, label, Icon }) => (
              <button key={t} role="radio" aria-checked={theme === t} tabIndex={theme === t ? 0 : -1} data-theme-choice={t} className={`icon-button${theme === t ? " on" : ""}`} onClick={() => setTheme(t)} data-tip={label} aria-label={label}>
                <Icon />
              </button>
            ))}
          </div>
          <span className="rail-version">design-build-lab · v{__APP_VERSION__}</span>
        </div>
      )}
    </aside>
  );
});

import { useEffect, useState } from "react";
import { NARROW, useMedia, useStore, type Theme } from "../store";
import { MoonIcon, RailIcon, SunIcon, SystemIcon } from "./icons";

const THEMES: { t: Theme; label: string; Icon: () => React.ReactElement }[] = [
  { t: "light", label: "Light", Icon: () => <SunIcon /> },
  { t: "dark", label: "Dark", Icon: () => <MoonIcon /> },
  { t: "system", label: "Follow the system", Icon: () => <SystemIcon /> },
];

/** The side rail: the app's name, the lab's projects, the theme and the version. */
export function Rail() {
  const { projects, projectsError, project, openProject, theme, setTheme, tool, openTool, blender } = useStore();
  const saved = () => localStorage.getItem("workbench.rail") === "collapsed";
  const narrow = useMedia(NARROW);
  const [collapsed, setCollapsed] = useState(() => narrow || saved());
  // a narrow window collapses the rail; widening it brings back the saved choice
  useEffect(() => setCollapsed(narrow || saved()), [narrow]);
  const toggle = () => {
    if (!narrow) localStorage.setItem("workbench.rail", collapsed ? "open" : "collapsed");
    setCollapsed(!collapsed);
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
          {!projects && !projectsError && <p className="rail-note">Loading projects</p>}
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
                      e.preventDefault();
                      openProject(p.id);
                    }}
                  >
                    <span className="rail-title">{p.title}</span>
                    <span className="rail-status">{p.status || (p.models.length ? `${p.models.length} model` : "no model")}</span>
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
                onClick={(e) => { e.preventDefault(); openTool(t.id); }}>
                <span className="rail-title">{t.title}</span>
                <span className="rail-status">{t.status}</span>
              </a>
            ))}
          </section>
        </nav>
      )}
      {!collapsed && (
        <div className="rail-foot">
          <div className="theme-switch" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ t, label, Icon }) => (
              <button key={t} role="radio" aria-checked={theme === t} className={`icon-button${theme === t ? " on" : ""}`} onClick={() => setTheme(t)} data-tip={label} aria-label={label}>
                <Icon />
              </button>
            ))}
          </div>
          <span className="rail-version">design-build-lab · v{__APP_VERSION__}</span>
        </div>
      )}
    </aside>
  );
}

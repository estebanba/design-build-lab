import { useState } from "react";
import { useStore, type Theme } from "../store";
import { MoonIcon, RailIcon, SunIcon, SystemIcon } from "./icons";

const THEMES: { t: Theme; label: string; Icon: () => React.ReactElement }[] = [
  { t: "light", label: "Light", Icon: () => <SunIcon /> },
  { t: "dark", label: "Dark", Icon: () => <MoonIcon /> },
  { t: "system", label: "Follow the system", Icon: () => <SystemIcon /> },
];

/** The side rail: the app's name, the lab's projects, the theme and the version. */
export function Rail() {
  const { projects, projectsError, project, openProject, theme, setTheme } = useStore();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("workbench.rail") === "collapsed");
  const toggle = () => {
    localStorage.setItem("workbench.rail", collapsed ? "open" : "collapsed");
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
                    className={`rail-item${p.id === project?.id ? " current" : ""}`}
                    aria-current={p.id === project?.id ? "page" : undefined}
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

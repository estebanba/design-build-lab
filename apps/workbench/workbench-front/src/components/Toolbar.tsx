import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { resetLayout, showView, viewsFor } from "./Workspace";
import {
  CheckIcon, ChecksIcon, ChevronDownIcon, CloseIcon, DownloadIcon, DrawingIcon, ElementsIcon, FitIcon, InputsIcon,
  LayoutIcon, ModelIcon, PropertiesIcon, RebuildIcon, TableIcon, ViewsIcon,
} from "./icons";

const ICON = {
  inputs: InputsIcon, viewer: ModelIcon, drawing: DrawingIcon, table: TableIcon, checks: ChecksIcon,
  properties: PropertiesIcon, elements: ElementsIcon,
} as const;

/** The project's toolbar, always in the same order: views, layout, build, model, and the selection at the right end. */
export function Toolbar() {
  const { project, result, building, rebuild, dockRef, viewRef, modelUrl, selection, select, modelFile, setModelFile } = useStore();
  const [menu, setMenu] = useState(false);
  const [, force] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const views = viewsFor(project, result);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  if (!project) return <div className="toolbar" />;
  const dock = dockRef.current;
  return (
    <div className="toolbar" role="toolbar" aria-label="Project">
      <div className="tool-group" ref={menuRef}>
        <button className="text-button with-icon" aria-haspopup="menu" aria-expanded={menu} onClick={() => { force((n) => n + 1); setMenu(!menu); }}>
          <ViewsIcon /> Views <ChevronDownIcon size={14} />
        </button>
        {menu && dock && (
          <ul className="menu" role="menu">
            {views.map((v) => {
              const Icon = ICON[v.component];
              const open = !!dock.getPanel(v.id);
              return (
                <li key={v.id} role="none">
                  <button role="menuitemcheckbox" aria-checked={open} onClick={() => { showView(dock, v); setMenu(false); }}>
                    <Icon /> <span>{v.title}</span> {open && <CheckIcon size={14} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button className="text-button with-icon" disabled={!dock} onClick={() => dock && resetLayout(dock, project, result)} title="Put every view back where it starts">
          <LayoutIcon /> Reset layout
        </button>
      </div>
      <div className="tool-group">
        <button className="text-button with-icon" onClick={() => viewRef.current?.fit()} disabled={!modelUrl}>
          <FitIcon /> Fit 3D
        </button>
        {project.parametric ? (
          <button className="text-button with-icon" onClick={rebuild} disabled={building} title={building ? "Building now" : "Build again with the same inputs (uses the cache)"}>
            <RebuildIcon /> Rebuild
          </button>
        ) : project.models.length > 1 ? (
          <select className="model-select" value={modelFile ?? ""} onChange={(e) => setModelFile(e.target.value)} aria-label="Model">
            {project.models.map((m) => <option key={m.file} value={m.file}>{m.file}</option>)}
          </select>
        ) : null}
        <a className={`text-button with-icon${modelUrl ? "" : " disabled"}`} href={modelUrl ?? undefined} download={project.parametric ? `${project.id}-${result?.build.slice(0, 8)}.ifc` : modelFile ?? undefined} aria-disabled={!modelUrl}>
          <DownloadIcon /> IFC
        </a>
      </div>
      {selection.length > 0 && (
        <div className="tool-group selection-chip">
          <span>{selection.length} selected</span>
          <button className="icon-button small" onClick={() => select([])} aria-label="Clear the selection" data-tip="Clear the selection (Esc)">
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

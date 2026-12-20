import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { resetLayout, showView, viewsFor } from "./Workspace";
import { BonsaiGroup } from "./BonsaiGroup";
import {
  CheckIcon, ChecksIcon, ChevronDownIcon, CloseIcon, DownloadIcon, DrawingIcon, FitIcon, LayoutIcon, ModelIcon,
  ImageIcon, RebuildIcon, SideLeftIcon, SideRightIcon, TableIcon, ViewsIcon,
} from "./icons";

const ICON = { viewer: ModelIcon, drawing: DrawingIcon, table: TableIcon, checks: ChecksIcon, image: ImageIcon } as const;

/** The project's toolbar, always in the same order: views, layout, build, model, and the selection at the right end. */
export function Toolbar() {
  const { project, result, building, rebuild, dock, viewRef, modelUrl, selection, select, modelFile, setModelFile, sides, toggleSide } = useStore();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const views = viewsFor(project, result);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // closes the menu only, keeps the selection
      setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  if (!project) return <div className="toolbar" />;
  return (
    <div className="toolbar" role="toolbar" aria-label="Project">
      <div className="tool-group">
        <button className={`text-button with-icon toggle${sides.left ? " on" : ""}`} aria-pressed={sides.left} onClick={() => toggleSide("left")}>
          <SideLeftIcon /> {project.parametric ? "Inputs" : "Elements"}
        </button>
      </div>
      <div className="tool-group" ref={menuRef}>
        <button className="text-button with-icon" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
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
        <button className="text-button with-icon" disabled={!dock} onClick={() => dock && resetLayout(dock, project, result)} title="Put the tiles back where they start">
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
      <BonsaiGroup />
      <div className="tool-end">
        {selection.length > 0 && (
          <div className="selection-chip">
            <span>{selection.length} selected</span>
            <button className="icon-button small" onClick={() => select([])} aria-label="Clear the selection" data-tip="Clear the selection (Esc)">
              <CloseIcon size={14} />
            </button>
          </div>
        )}
        <button className={`text-button with-icon toggle${sides.right ? " on" : ""}`} aria-pressed={sides.right} onClick={() => toggleSide("right")}>
          <SideRightIcon /> Properties
        </button>
      </div>
    </div>
  );
}

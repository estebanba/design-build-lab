import { memo, useEffect, useRef, useState } from "react";
import { useWorkspace } from "./commands";
import { useCompare } from "../modules/compare/state";
import { usePrefs } from "./prefs";
import { useBuild } from "../modules/build/state";
import { useModel } from "../modules/model/state";
import { useProject } from "../modules/project/state";
import { viewIcon, viewsFor } from "./views";
import { BonsaiGroup } from "../modules/integrations/BonsaiGroup";
import { CheckIcon, ChevronDownIcon, CloseIcon, DownloadIcon, FitIcon, LayoutIcon, RebuildIcon, SideLeftIcon, SideRightIcon, ViewsIcon } from "../ui/icons";


/** The project's toolbar, always in the same order: views, layout, build, model, and the selection at the right end. */
export const Toolbar = memo(function Toolbar() {
  const { project } = useProject();
  const { result, building, rebuild } = useBuild();
  const { modelUrl, selection, select, modelFile, setModelFile } = useModel();
  const { sides, toggleSide } = usePrefs();
  const ws = useWorkspace();
  const { compare } = useCompare();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const views = viewsFor(project, result);
  // Reset layout can be taken back while the layout is untouched
  const [undoLayout, setUndoLayout] = useState<object | null>(null);
  useEffect(() => {
    setUndoLayout(null);
  }, [project?.id]);
  useEffect(() => {
    if (!undoLayout || !ws.ready) return;
    let first = true; // resetting fires one change itself
    const off = ws.onChange(() => {
      if (first) first = false;
      else setUndoLayout(null);
    });
    const t = window.setTimeout(() => setUndoLayout(null), 10000);
    return () => {
      window.clearTimeout(t);
      off();
    };
  }, [undoLayout, ws]);

  // the Views menu follows the menu-button pattern: focus moves into it, arrows move, Escape returns
  const items = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>(".menu button") ?? [])];
  useEffect(() => {
    if (menu) items()[0]?.focus();
  }, [menu]);
  const closeMenu = (focusTrigger = true) => {
    setMenu(false);
    if (focusTrigger) trigger.current?.focus();
  };
  const onMenuKey = (e: React.KeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Tab") setMenu(false);
  };

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // closes the menu only, keeps the selection
      closeMenu();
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
      {project.parametric && (
        <div className="tool-group">
          <button className={`text-button with-icon toggle${sides.left ? " on" : ""}`} aria-pressed={sides.left} onClick={() => toggleSide("left")} aria-label="Design column">
            <SideLeftIcon /> Design
          </button>
          <div className="mode-switch" role="group" aria-label="What the centre shows">
            <button className={ws.mode === "design" ? "on" : undefined} aria-pressed={ws.mode === "design"} onClick={() => ws.setMode("design")}>Views</button>
            <button className={ws.mode === "compare" ? "on" : undefined} aria-pressed={ws.mode === "compare"} onClick={() => ws.setMode("compare")}>
              Compare{compare.length ? ` ${compare.length}` : ""}
            </button>
          </div>
        </div>
      )}
      <div className="tool-group" ref={menuRef}>
        <button ref={trigger} className="text-button with-icon" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}
          onKeyDown={(e) => { if (e.key === "ArrowDown" && !menu) { e.preventDefault(); setMenu(true); } }}>
          <ViewsIcon /> Views <ChevronDownIcon size={14} />
        </button>
        {menu && ws.ready && (
          <ul className="menu" role="menu" aria-label="Views" onKeyDown={onMenuKey}>
            {views.map((v) => {
              const Icon = viewIcon(v.component);
              const open = ws.isOpen(v.id);
              return (
                <li key={v.id} role="none">
                  <button role="menuitemcheckbox" aria-checked={open} tabIndex={-1} onClick={() => { ws.show(v); closeMenu(false); }}>
                    <Icon /> <span>{v.title}</span> {open && <CheckIcon size={14} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {undoLayout ? (
          <button className="text-button with-icon" onClick={() => { ws.restore(undoLayout); setUndoLayout(null); }} title="Put the tiles back as they were">
            <LayoutIcon /> Undo the reset
          </button>
        ) : (
          <button className="text-button with-icon" disabled={!ws.ready} onClick={() => { setUndoLayout(ws.snapshot()); ws.reset(viewsFor(project, result)); }} title="Put the tiles back where they start (can be undone)">
            <LayoutIcon /> Reset layout
          </button>
        )}
      </div>
      <div className="tool-group">
        <button className="text-button with-icon" onClick={ws.fit3d} disabled={!modelUrl}>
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
        <a className={`text-button with-icon${modelUrl ? "" : " disabled"}`} href={modelUrl ?? undefined} download={project.parametric ? (result ? `${project.id}-${result.build.slice(0, 8)}.ifc` : undefined) : modelFile ?? undefined} aria-disabled={!modelUrl}>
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
          <SideRightIcon /> Inspect
        </button>
      </div>
    </div>
  );
});

import { memo, useEffect, useState } from "react";
import { useWorkspace } from "./commands";
import { useCompare } from "../modules/compare/state";
import { usePrefs } from "./prefs";
import { useBuild } from "../modules/build/state";
import { useModel } from "../modules/model/state";
import { useProject } from "../modules/project/state";
import { viewIcon, viewsFor } from "./views";
import { ModelMenu } from "../modules/integrations/ModelMenu";
import { MenuButton } from "../ui/Menu";
import { CheckIcon, CloseIcon, LayoutIcon, SideLeftIcon, SideRightIcon, ViewsIcon } from "../ui/icons";

/** The project's toolbar, one group per thing it acts on: the Design column and what the centre shows; the
 * workspace's views and layout; the model (rebuild, IFC, Bonsai); at the right end the selection and Inspect. */
export const Toolbar = memo(function Toolbar() {
  const { project } = useProject();
  const { result } = useBuild();
  const { selection, select, modelFile, setModelFile } = useModel();
  const { sides, toggleSide } = usePrefs();
  const ws = useWorkspace();
  const { compare } = useCompare();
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

  if (!project) return <div className="toolbar" />;
  const comparing = ws.mode === "compare";
  return (
    <div className="toolbar" role="toolbar" aria-label="Project">
      {project.parametric && (
        <div className="tool-group">
          <button className={`text-button with-icon toggle${sides.left ? " on" : ""}`} aria-pressed={sides.left} onClick={() => toggleSide("left")} aria-label="Design column">
            <SideLeftIcon /> Design
          </button>
          <div className="mode-switch" role="group" aria-label="What the centre shows">
            <button className={!comparing ? "on" : undefined} aria-pressed={!comparing} onClick={() => ws.setMode("design")}>Workspace</button>
            <button className={comparing ? "on" : undefined} aria-pressed={comparing} onClick={() => ws.setMode("compare")}>
              Compare{compare.length ? ` ${compare.length}` : ""}
            </button>
          </div>
        </div>
      )}
      {!comparing && (
        <div className="tool-group">
          <MenuButton label="Views" icon={<ViewsIcon />}>
            {(close) => views.map((v) => {
              const Icon = viewIcon(v.component);
              const open = ws.isOpen(v.id);
              return (
                <button key={v.id} role="menuitem" tabIndex={-1} onClick={() => { ws.show(v); close(false); }}>
                  <Icon /> <span>{v.title}</span> {open && <><CheckIcon size={14} /><span className="sr-only"> (open)</span></>}
                </button>
              );
            })}
          </MenuButton>
          {undoLayout ? (
            <button className="text-button with-icon" onClick={() => { ws.restore(undoLayout); setUndoLayout(null); }} title="Put the tiles back as they were">
              <LayoutIcon /> Undo the reset
            </button>
          ) : (
            <button className="text-button with-icon" disabled={!ws.ready} onClick={() => { setUndoLayout(ws.snapshot()); ws.reset(views); }} title="Put the tiles back where they start (can be undone)">
              <LayoutIcon /> Reset layout
            </button>
          )}
        </div>
      )}
      {!project.parametric && project.models.length > 1 && (
        <div className="tool-group">
          <select className="model-select" value={modelFile ?? ""} onChange={(e) => setModelFile(e.target.value)} aria-label="Model file">
            {project.models.map((m) => <option key={m.file} value={m.file}>{m.file}</option>)}
          </select>
        </div>
      )}
      <ModelMenu />
      <div className="tool-end">
        {selection.length > 0 && (
          <div className="selection-chip">
            <span>{selection.length} selected</span>
            <button className="icon-button small" onClick={() => select([])} aria-label="Clear the selection" data-tip="Clear the selection (Esc)">
              <CloseIcon size={14} />
            </button>
          </div>
        )}
        {!comparing && (
          <button className={`text-button with-icon toggle${sides.right ? " on" : ""}`} aria-pressed={sides.right} onClick={() => toggleSide("right")} aria-label="Inspect column">
            <SideRightIcon /> Inspect
          </button>
        )}
      </div>
    </div>
  );
});

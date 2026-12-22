import { useEffect, useState } from "react";
import type { IDockviewHeaderActionsProps } from "dockview-react";
import { MaximizeIcon, MinimizeIcon } from "./icons";

/** In every tile's tab bar: full screen within the workspace, and back. Double-clicking a tab does the same.
 * While maximized, a muted note says how many tiles are hidden; Escape restores them (app/App.tsx). */
export function MaximizeAction({ api, containerApi }: IDockviewHeaderActionsProps) {
  const [max, setMax] = useState(api.isMaximized());
  const [others, setOthers] = useState(containerApi.groups.length - 1);
  useEffect(() => {
    const update = () => {
      setMax(api.isMaximized());
      setOthers(containerApi.groups.length - 1);
    };
    const a = containerApi.onDidMaximizedGroupChange(update);
    const b = containerApi.onDidLayoutChange(update);
    return () => {
      a.dispose();
      b.dispose();
    };
  }, [api, containerApi]);

  const label = max ? "Restore the tiles (Esc)" : "Full screen in the workspace";
  return (
    <div className="tile-actions">
      {max && others > 0 && (
        <span className="tile-note">
          {others} more {others === 1 ? "tile" : "tiles"} · Esc to restore
        </span>
      )}
      <button className="tool" onClick={() => (max ? api.exitMaximized() : api.maximize())} aria-label={label} data-tip={label}>
        {max ? <MinimizeIcon size={14} /> : <MaximizeIcon size={14} />}
      </button>
    </div>
  );
}

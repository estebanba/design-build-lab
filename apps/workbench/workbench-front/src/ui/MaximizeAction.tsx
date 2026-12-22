import { useEffect, useState } from "react";
import type { IDockviewHeaderActionsProps } from "dockview-react";
import { MaximizeIcon, MinimizeIcon } from "./icons";

/** In every tile's tab bar: full screen within the workspace, and back. Double-clicking a tab does the same. */
export function MaximizeAction({ api, containerApi }: IDockviewHeaderActionsProps) {
  const [max, setMax] = useState(api.isMaximized());
  useEffect(() => {
    const d = containerApi.onDidMaximizedGroupChange(() => setMax(api.isMaximized()));
    return () => d.dispose();
  }, [api, containerApi]);
  const label = max ? "Restore the tiles" : "Full screen in the workspace";
  return (
    <div className="tile-actions">
      <button className="tool" onClick={() => (max ? api.exitMaximized() : api.maximize())} aria-label={label} data-tip={label}>
        {max ? <MinimizeIcon size={14} /> : <MaximizeIcon size={14} />}
      </button>
    </div>
  );
}

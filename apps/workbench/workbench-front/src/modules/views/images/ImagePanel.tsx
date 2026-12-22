import type { IDockviewPanelProps } from "dockview-react";
import { useProject } from "../../project/state";
import { api } from "../../../core/api";

/** A saved picture or drawing export of the project (images/ or drawings/): PNG, JPEG, WebP, SVG or PDF. */
export function ImagePanel({ params }: IDockviewPanelProps<{ id: string; folder: string; file: string }>) {
  const { project } = useProject();
  if (!project) return null;
  const url = api.fileUrl(project.id, params.folder, params.file);
  return (
    <div className="image-panel">
      {params.file.toLowerCase().endsWith(".pdf") ? (
        <iframe title={params.file} src={`${url}#view=Fit&toolbar=1`} />
      ) : (
        <img src={url} alt={params.file} />
      )}
    </div>
  );
}

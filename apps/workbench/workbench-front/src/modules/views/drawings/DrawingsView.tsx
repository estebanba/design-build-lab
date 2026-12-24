import { useEffect, useState } from "react";
import { useDrawings } from "./source";
import { useProject } from "../../project/state";
import { read, write } from "../../../core/storage";
import { SheetPicker, splitTitle, type SheetOption } from "../../../ui/SheetPicker";
import { DrawingPanel } from "./DrawingPanel";
import { ImagePanel } from "../images/ImagePanel";

const fileTitle = (file: string) => `${file.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")} · ${file.split(".").pop()!.toUpperCase()}`;

/** One view for every drawing: the build's drawings (grouped by sub-project), or for a project that opens as
 * a model the drawings Bonsai made from it; then the project's saved exports and pictures. The
 * sheet shown is kept per project. */
export function DrawingsView() {
  const { project } = useProject();
  const { drawings, state, error } = useDrawings();
  const key = `workbench.sheet.drawings.${project?.id}`;
  const [chosen, setChosen] = useState<string>(() => read(key, ""));
  useEffect(() => setChosen(read(key, "")), [key]);
  if (!project) return null;
  const options: SheetOption[] = [
    ...drawings.map((d) => ({ id: `drawing:${d.id}`, ...splitTitle(d.title, "Drawings") })),
    ...(project.images ?? []).map((im) => ({ id: `image:${im.folder}/${im.file}`, group: "Saved exports", label: fileTitle(im.file) })),
  ];
  if (!options.length) {
    return (
      <p className={`panel-note${state === "error" ? " error" : ""}`}>
        {state === "loading" ? (project.parametric ? "Building…" : "Reading the drawings Bonsai made…") : state === "error" ? `No drawings: ${error}` : project.parametric ? "No drawings in this project" : "No drawings yet. Set up plans and sections in Bonsai (Drawings), then Model, Make the drawings in Bonsai."}
      </p>
    );
  }
  const id = options.some((o) => o.id === chosen) ? chosen : options[0].id;
  const pick = (v: string) => {
    setChosen(v);
    write(key, v);
  };
  const image = id.startsWith("image:") ? project.images?.find((im) => `image:${im.folder}/${im.file}` === id) : null;
  return (
    <div className="sheet-view">
      <SheetPicker id="pick-drawing" label="Drawing" options={options} value={id} onChange={pick} />
      <div className="sheet-body">
        {image ? <ImagePanel key={id} params={{ id: image.file, folder: image.folder, file: image.file }} /> : <DrawingPanel key={id} params={{ id: id.slice(8) }} />}
      </div>
    </div>
  );
}

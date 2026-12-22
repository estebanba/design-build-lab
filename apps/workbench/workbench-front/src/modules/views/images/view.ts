import type { ViewModule } from "../../../app/views";
import { ImageIcon } from "../../../ui/icons";
import { ImagePanel } from "./ImagePanel";

/** Saved pictures and drawing exports in the project's folders. */
export const imageView: ViewModule = {
  kind: "image", component: ImagePanel, icon: ImageIcon,
  views: (p) => (p.images ?? []).map((im) => ({
    id: `image:${im.folder}/${im.file}`,
    title: `${im.file.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")} · ${im.file.split(".").pop()!.toUpperCase()}`,
    component: "image",
    params: { id: im.file, folder: im.folder, file: im.file },
  })),
};

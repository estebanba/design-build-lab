// Outline icons drawn after Lucide (https://lucide.dev, ISC license). No icon package: one action, one icon.
const base = {
  width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2,
  strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false,
} as const;
type P = { size?: number };
const I = (children: React.ReactNode) => ({ size = 16 }: P) => <svg {...base} width={size} height={size}>{children}</svg>;

/** 3D view (lucide: box) */
export const ModelIcon = I(<><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></>);
/** Inputs (lucide: sliders-horizontal) */
export const InputsIcon = I(<><path d="M21 4h-7" /><path d="M10 4H3" /><path d="M21 12h-9" /><path d="M8 12H3" /><path d="M21 20h-5" /><path d="M12 20H3" /><path d="M14 2v4" /><path d="M8 10v4" /><path d="M16 18v4" /></>);
/** Tables (lucide: table) */
export const TableIcon = I(<><path d="M12 3v18" /><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18" /><path d="M3 15h18" /></>);
/** Drawings (lucide: ruler) */
export const DrawingIcon = I(<><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" /><path d="m14.5 12.5 2-2" /><path d="m11.5 9.5 2-2" /><path d="m8.5 6.5 2-2" /><path d="m17.5 15.5 2-2" /></>);
/** Checks (lucide: circle-check) */
export const ChecksIcon = I(<><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>);
/** Properties (lucide: info) */
export const PropertiesIcon = I(<><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></>);
/** Elements (lucide: list) */
export const ElementsIcon = I(<><path d="M3 12h.01" /><path d="M3 18h.01" /><path d="M3 6h.01" /><path d="M8 12h13" /><path d="M8 18h13" /><path d="M8 6h13" /></>);
/** Rebuild (lucide: refresh-cw) */
export const RebuildIcon = I(<><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>);
/** Download (lucide: download) */
export const DownloadIcon = I(<><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>);
/** Back to the decided values (lucide: undo-2) */
export const ResetIcon = I(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" /></>);
/** Undo and redo a change of the inputs (lucide: undo, redo) */
export const UndoIcon = I(<><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></>);
export const RedoIcon = I(<><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" /></>);
/** Views menu (lucide: panels-top-left) */
export const ViewsIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18" /><path d="M9 21V9" /></>);
/** Reset layout (lucide: layout-dashboard) */
export const LayoutIcon = I(<><rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" /></>);
/** Fit to view (lucide: locate-fixed, without the dot: not the four corners of "full screen") */
export const FitIcon = I(<><circle cx="12" cy="12" r="8" /><path d="M12 2v4" /><path d="M12 18v4" /><path d="M2 12h4" /><path d="M18 12h4" /></>);
/** Collapse or open the project rail (lucide: panel-left) */
/** Compare (lucide: columns-3) */
export const CompareIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="M15 3v18" /></>);
export const RailIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /></>);
export const CloseIcon = I(<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>);
export const CheckIcon = I(<path d="M20 6 9 17l-5-5" />);
export const ChevronDownIcon = I(<path d="m6 9 6 6 6-6" />);
export const SunIcon = I(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></>);
export const MoonIcon = I(<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />);
export const SystemIcon = I(<><rect width="20" height="14" x="2" y="3" rx="2" /><path d="M8 21h8" /><path d="M12 17v4" /></>);
/** Full screen within the workspace (lucide: maximize-2) */
export const MaximizeIcon = I(<><path d="M15 3h6v6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" /><path d="M9 21H3v-6" /></>);
/** Back to the tiles (lucide: minimize-2) */
export const MinimizeIcon = I(<><path d="m14 10 7-7" /><path d="M20 10h-6V4" /><path d="m3 21 7-7" /><path d="M4 14h6v6" /></>);
/** The left side panel (lucide: panel-left) and the right one (lucide: panel-right) */
export const SideLeftIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /></>);
export const SideRightIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M15 3v18" /></>);
/** A saved picture or drawing export (lucide: image) */
export const ImageIcon = I(<><rect width="18" height="18" x="3" y="3" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></>);
/** Blender and Bonsai (lucide: orbit) */
export const BlenderIcon = I(<><path d="M20.341 6.484A10 10 0 0 1 10.266 21.85" /><path d="M3.659 17.516A10 10 0 0 1 13.74 2.152" /><circle cx="12" cy="12" r="3" /><circle cx="19" cy="5" r="2" /><circle cx="5" cy="19" r="2" /></>);
/** Send the selection (lucide: arrow-up-right) */
export const SendIcon = I(<><path d="M7 7h10v10" /><path d="M7 17 17 7" /></>);
/** Take a selection back (lucide: arrow-down-left) */
export const ReceiveIcon = I(<><path d="M17 7 7 17" /><path d="M17 17H7V7" /></>);
/** Tools section (lucide: plug) */
export const PlugIcon = I(<><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" /></>);

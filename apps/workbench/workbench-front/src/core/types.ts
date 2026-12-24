/** What the back end answers. Mirrors src/lab/workbench (Python) and apps/workbench/SPEC.md section 4. */

export interface ModelFile {
  file: string;
  bytes: number;
}

export interface ImageFile {
  file: string;
  folder: "images" | "drawings";
  bytes: number;
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  parametric: boolean;
  /** a model project whose `analyse.py` reads tables, checks and a summary from its model */
  analysis?: boolean;
  models: ModelFile[];
  images: ImageFile[];
}

/** A sub-project: elements, inputs and tables carry its id. */
export interface PartDef {
  id: string;
  title: string;
}

export interface Param {
  key: string;
  label: string;
  group: string;
  unit: string;
  step: number;
  min: number | null;
  max: number | null;
  note: string;
  type: "number" | "choice";
  choices: string[] | null;
  default: number | string;
  part?: string;
}

export interface Description {
  title: string;
  summary: string;
  params: Param[];
  parts?: PartDef[];
}

export type Values = Record<string, number | string>;

export interface Product {
  key: string;
  name: string;
  brand: string;
  spec: string;
  unit: string;
  price: number | null;
  price_status: string;
  price_date: string;
  supplier: string;
  url: string;
}

export interface Shape {
  min: [number, number, number];
  size: [number, number, number];
  kind?: string;
}

/** One element of the model. From the build (parametric) or read from the IFC (viewer only). */
export interface Element {
  guid: string;
  key?: string;
  name: string;
  ifc_class: string;
  tag?: string | null;
  material?: string;
  product?: Product | null;
  shapes?: Shape[];
  part?: string | null;
}

export type Cell = string | number | boolean | null;

export interface Row {
  cells: Cell[];
  ids: string[];
  ok: boolean | null;
  link: string | null;
}

export interface Table {
  id: string;
  title: string;
  columns: string[];
  rows: Row[];
  units?: string[];
  /** the column whose cell shows each row's `link` */
  link_col?: number;
}

export interface Drawing {
  id: string;
  title: string;
  svg: string;
  /** the project axes the sheet shows, right and up ("xz": an elevation, "yz": a section); none: not a view */
  axes?: string;
}

export type Axis = "x" | "y" | "z";
/** How an element's low and high faces along an axis move per unit of an input (1 and 1: it moves along;
 * 0 and 1: it stretches). */
export interface Effect { id: string; axis: Axis; lo: number; hi: number }
/** An input that can be changed by dragging elements in a view (lab.workbench.handles). */
export interface Handle {
  param: string;
  label: string;
  /** the GlobalIds you grab it by */
  grips: string[];
  effects: Effect[];
}

export interface ModelCheck {
  schema: string;
  issues: number;
  triangulated: number;
  failed: number;
  ok: boolean;
  messages: string[];
}

/** An explanation of a summary value: tooltip line, modal sections, this build's numbers, a 3D diagram. */
export interface HelpEntry {
  title: string;
  short: string;
  sections: { heading: string; body: string[] }[];
  rows: [string, string, boolean | null][];
  words?: [string, string][];
  diagram: { kind: string; caption: string; [key: string]: unknown };
}

export interface SummaryItem {
  label: string;
  /** plain text, always there; the app formats `number` (with `unit`, `of`, `approx`) when it is given */
  value: string;
  number?: number;
  unit?: string;
  /** the limit the number is checked against */
  of?: number;
  /** an estimate */
  approx?: boolean;
  ok?: boolean;
  help?: string;
}

export interface BuildResult {
  elements: Element[];
  help?: Record<string, HelpEntry>;
  parts?: PartDef[];
  tables: Table[];
  checks: Table[];
  drawings: Drawing[];
  summary: SummaryItem[];
  /** inputs that can be dragged in the views */
  handles?: Handle[];
  notes: string[];
  model: string;
  check: ModelCheck;
  build: string;
  modelUrl: string;
}

/** A design variant: named input values in projects/<id>/variants/<id>.json, versioned (each save appends). */
export interface VariantVersion {
  v: number;
  at: string;
  message: string;
  values: Values;
}
export interface Variant {
  id: string;
  name: string;
  notes: string;
  versions: VariantVersion[];
}

/** One column of the Compare view: a label and the inputs to build. */
export interface CompareItem {
  key: string;
  label: string;
  sub?: string;
  values: Values;
}

/** The views of the tiled workspace. Inputs, Elements and Properties live in the side panels instead. */
export type ViewKind = "viewer" | "drawings" | "sheets" | "checks";
export interface ViewDef {
  id: string;
  title: string;
  component: ViewKind;
  params?: { id: string; folder?: string; file?: string };
}

/** Properties of one element read from the IFC: group name to property to value. */
export type ElementInfo = Record<string, Record<string, string>>;

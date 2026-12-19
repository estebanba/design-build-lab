/** What the back end answers. Mirrors src/lab/workbench (Python) and apps/workbench/SPEC.md section 4. */

export interface ModelFile {
  file: string;
  bytes: number;
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  parametric: boolean;
  models: ModelFile[];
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
}

export interface Description {
  title: string;
  summary: string;
  params: Param[];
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
}

export interface Drawing {
  id: string;
  title: string;
  svg: string;
}

export interface ModelCheck {
  schema: string;
  issues: number;
  triangulated: number;
  failed: number;
  ok: boolean;
  messages: string[];
}

export interface BuildResult {
  elements: Element[];
  tables: Table[];
  checks: Table[];
  drawings: Drawing[];
  summary: { label: string; value: string; ok?: boolean }[];
  notes: string[];
  model: string;
  check: ModelCheck;
  build: string;
  modelUrl: string;
}

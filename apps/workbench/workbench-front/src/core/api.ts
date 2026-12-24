import type { BuildResult, Description, Drawing, Project, SummaryItem, Table, Values, Variant } from "./types";

/** Every back-end call, newest first, for the Dev Panel (development only). */
export interface CallLog {
  at: number;
  method: string;
  path: string;
  status: number;
  ms: number;
  body: string;
}
const log: CallLog[] = [];
const listeners = new Set<() => void>();
let version = 0; // counts every change: the length stops changing once the log is full (200)
export const calls = {
  list: () => log,
  version: () => version,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  clear() {
    log.length = 0;
    version++;
    listeners.forEach((l) => l());
  },
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const t0 = performance.now();
  let status = 0;
  let text = "";
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    status = res.status;
    text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, data?.error ?? res.statusText, data?.detail);
    return data as T;
  } catch (e) {
    if (e instanceof ApiError || (e as Error).name === "AbortError") throw e;
    throw new ApiError(status, status ? "the back end answered something unreadable" : "the back end is not running (./dev.sh)");
  } finally {
    if (import.meta.env.DEV) {
      log.unshift({ at: Date.now(), method, path, status, ms: Math.round(performance.now() - t0), body: text.slice(0, 20000) });
      if (log.length > 200) log.pop();
      version++;
      listeners.forEach((l) => l());
    }
  }
}

export interface BonsaiSync {
  values: Values;
  changes: { key: string; label: string; unit: string; from: number; to: number }[];
  unmapped: { guid: string; name: string; by: number }[];
  removed: string[];
  added: string[];
  saved: boolean;
  error?: string;
}

export interface BlenderStatus { reachable: boolean; port: number; server: string }

export const api = {
  blenderStatus: () => request<BlenderStatus>("GET", "/blender/status"),
  cadcraftStatus: () => request<BlenderStatus>("GET", "/cadcraft/status"),
  blenderInfo: () => request<{ blender: string; bonsai: string | null; file: string | null }>("GET", "/blender/info"),
  blenderOpen: (body: { project: string; build?: string; file: string }) => request<{ loaded: string }>("POST", "/blender/open", body),
  blenderSelection: () => request<{ guids: string[]; file: string | null }>("GET", "/blender/selection"),
  blenderSelect: (guids: string[]) => request<{ selected: number; asked: number }>("POST", "/blender/select", { guids }),
  doc: async (name: string) => {
    const r = await fetch(`/api/docs/${name}`);
    if (!r.ok) throw new ApiError(r.status, "doc not found");
    return r.text();
  },
  projects: () => request<{ projects: Project[] }>("GET", "/projects").then((r) => r.projects),
  describe: (id: string) => request<Description>("GET", `/projects/${id}`),
  build: (id: string, values: Values, signal?: AbortSignal) =>
    request<BuildResult>("POST", `/projects/${id}/build`, { values }, signal),
  variants: (id: string) => request<{ variants: Variant[]; invalid: { file: string; error: string }[] }>("GET", `/projects/${id}/variants`),
  createVariant: (id: string, body: { name: string; notes?: string; message?: string; values: Values }) =>
    request<Variant>("POST", `/projects/${id}/variants`, body),
  saveVersion: (id: string, vid: string, body: { message?: string; values: Values }) =>
    request<Variant>("POST", `/projects/${id}/variants/${vid}/versions`, body),
  editVariant: (id: string, vid: string, body: { name?: string; notes?: string }) =>
    request<Variant>("PATCH", `/projects/${id}/variants/${vid}`, body),
  deleteVariant: (id: string, vid: string) => request<null>("DELETE", `/projects/${id}/variants/${vid}`),
  modelUrl: (id: string, file: string) => `/api/projects/${id}/models/${file}`,
  /** the working copy a parametric project is edited in, in Bonsai */
  bonsaiCopy: (id: string) => request<{ exists: boolean; file: string; at: string | null; synced: string | null }>("GET", `/projects/${id}/bonsai`),
  bonsaiEdit: (id: string, body: { build: string; file: string; values: Values; fresh?: boolean }) =>
    request<{ file: string; made: boolean; opened: boolean }>("POST", `/projects/${id}/bonsai/edit`, body),
  bonsaiSync: (id: string) => request<BonsaiSync>("POST", `/projects/${id}/bonsai/sync`, {}),
  /** a model project's tables, checks and summary, read from one of its models by its analysis */
  modelAnalysis: (id: string, file: string) => request<{ tables: Table[]; checks: Table[]; summary: SummaryItem[] }>("GET", `/projects/${id}/analysis/${encodeURIComponent(file)}`),
  /** the drawings Bonsai made from the drawings set up in a model (its SVGs, next to the IFC) */
  modelDrawings: (id: string, file: string) => request<{ drawings: Drawing[] }>("GET", `/projects/${id}/drawings/${encodeURIComponent(file)}`),
  /** Bonsai (re)makes the model's drawings (a standard set first if it has none); the model must be open in Bonsai */
  makeDrawings: (id: string, file: string) => request<{ made: string[]; failed: string[]; added: string[]; open: string | null }>("POST", `/projects/${id}/drawings/${encodeURIComponent(file)}/make`, {}),
  fileUrl: (id: string, folder: string, file: string) =>
    `/api/projects/${id}/files/${folder}/${encodeURIComponent(file)}`,
};

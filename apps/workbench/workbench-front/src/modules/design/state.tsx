import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../../core/api";
import type { Description, Values, Variant } from "../../core/types";
import { useProject } from "../project/state";
import { read, write } from "../../core/storage";

type From = { id: string; v: number } | null;

/** The design: a parametric project's inputs, the decided design (build.py's defaults), the saved variants
 * and which version the inputs came from. */
export interface DesignState {
  description: Description | null;
  values: Values;
  /** the project the description and values were loaded for (null while a switch is under way) */
  valuesFor: string | null;
  /** reading the inputs failed */
  describeError: string | null;
  setValue: (key: string, v: number | string) => void;
  resetValues: () => void;
  /** the project's saved variants (projects/<id>/variants/), and where the inputs came from */
  variants: Variant[];
  variantsError: string | null;
  current: From;
  /** what replaced the inputs last (a reset, a loaded variant or Compare column) and the inputs before it;
   * kept until the next edit, so a load never loses unsaved inputs */
  undo: { what: string; values: Values; current: From } | null;
  undoLoad: () => void;
  /** the values with every input present: unknown keys dropped, missing ones at their default */
  complete: (v: Values) => Values;
  /** put values into the inputs; `from` names the variant version they came from (null: none) */
  loadValues: (v: Values, from: From, what: string) => void;
  saveVersion: (message: string) => Promise<void>;
  saveVariant: (name: string, message: string) => Promise<void>;
  removeVariant: (id: string) => Promise<void>;
}

const Ctx = createContext<DesignState | null>(null);

export function useDesign(): DesignState {
  const s = useContext(Ctx);
  if (!s) throw new Error("useDesign outside DesignProvider");
  return s;
}

export function DesignProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const [description, setDescription] = useState<Description | null>(null);
  const [values, setValues] = useState<Values>({});
  // on a switch, the render that sees the new project still holds the old values, which must not be built
  // or saved under the new project's name
  const [valuesFor, setValuesFor] = useState<string | null>(null);
  const [describeError, setDescribeError] = useState<string | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [variantsError, setVariantsError] = useState<string | null>(null);
  const [current, setCurrent] = useState<From>(null);
  const [undo, setUndo] = useState<DesignState["undo"]>(null);

  useEffect(() => {
    setDescription(null);
    setValuesFor(null);
    setDescribeError(null);
    setVariants([]);
    setVariantsError(null);
    setCurrent(read(`workbench.variant.${project?.id}`, null));
    setUndo(null);
    if (!project?.parametric) return;
    let live = true;
    api.variants(project.id).then(
      (r) => {
        if (!live) return;
        setVariants(r.variants);
        setVariantsError(r.invalid.length ? `Not listed, the file can't be read: ${r.invalid.map((x) => `${x.file} (${x.error})`).join("; ")}` : null);
      },
      (e: ApiError) => live && setVariantsError(e.message),
    );
    api.describe(project.id).then(
      (d) => {
        if (!live) return;
        const defaults = Object.fromEntries(d.params.map((p) => [p.key, p.default]));
        const saved = read<Values>(`workbench.values.${project.id}`, {});
        const known = Object.fromEntries(Object.entries(saved).filter(([k]) => k in defaults));
        setDescription(d);
        setValues({ ...defaults, ...known });
        setValuesFor(project.id);
      },
      (e: ApiError) => live && setDescribeError(e.message),
    );
    return () => {
      live = false;
    };
  }, [project]);

  // the inputs are kept per project, so a reload starts where you left
  useEffect(() => {
    if (project && valuesFor === project.id) write(`workbench.values.${project.id}`, values);
  }, [project, values, valuesFor]);

  const markCurrent = useCallback((c: From) => {
    setCurrent(c);
    if (project) write(`workbench.variant.${project.id}`, c);
  }, [project]);
  const setValue = useCallback((key: string, v: number | string) => {
    setValues((s) => ({ ...s, [key]: v }));
    setUndo(null);
  }, []);
  const complete = useCallback((v: Values): Values => {
    if (!description) return v;
    return Object.fromEntries(description.params.map((p) => [p.key, p.key in v ? v[p.key] : p.default]));
  }, [description]);
  // replacing the inputs (a load or a reset) keeps the ones before it for an undo
  const loadValues = useCallback((v: Values, from: From, what: string) => {
    const next = complete(v);
    const same = description?.params.every((p) => next[p.key] === values[p.key]) ?? false;
    setUndo(same ? null : { what, values, current });
    setValues(next);
    markCurrent(from);
  }, [complete, description, values, current, markCurrent]);
  const resetValues = useCallback(() => {
    if (description) loadValues(Object.fromEntries(description.params.map((p) => [p.key, p.default])), null, "reset");
  }, [description, loadValues]);
  const undoLoad = useCallback(() => {
    if (!undo) return;
    setValues(undo.values);
    markCurrent(undo.current);
    setUndo(null);
  }, [undo, markCurrent]);

  const saveVersion = useCallback(async (message: string) => {
    if (!project || !current) return;
    const updated = await api.saveVersion(project.id, current.id, { message, values });
    setVariants((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    markCurrent({ id: updated.id, v: updated.versions[updated.versions.length - 1].v });
  }, [project, current, values, markCurrent]);
  const saveVariant = useCallback(async (name: string, message: string) => {
    if (!project) return;
    const made = await api.createVariant(project.id, { name, message, values });
    setVariants((list) => [...list, made].sort((a, b) => a.name.localeCompare(b.name)));
    markCurrent({ id: made.id, v: 1 });
  }, [project, values, markCurrent]);
  const removeVariant = useCallback(async (id: string) => {
    if (!project) return;
    await api.deleteVariant(project.id, id);
    setVariants((list) => list.filter((x) => x.id !== id));
    if (current?.id === id) markCurrent(null);
  }, [project, current, markCurrent]);

  const value = useMemo(() => ({
    description, values, valuesFor, describeError, setValue, resetValues, variants, variantsError, current, undo,
    undoLoad, complete, loadValues, saveVersion, saveVariant, removeVariant,
  }), [
    description, values, valuesFor, describeError, setValue, resetValues, variants, variantsError, current, undo,
    undoLoad, complete, loadValues, saveVersion, saveVariant, removeVariant,
  ]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

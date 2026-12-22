import { memo, useEffect, useRef, useState } from "react";
import { ApiError } from "../../core/api";
import { useCompare } from "../compare/state";
import { useDesign } from "./state";
import { versionTime } from "../../core/format";
import { useProject } from "../project/state";
import { ChevronDownIcon, CloseIcon, RedoIcon, ResetIcon, UndoIcon } from "../../ui/icons";
import { MOD } from "../../core/format";
import type { CompareItem, Values, Variant } from "../../core/types";

const at = (iso: string) => versionTime(iso);
const same = (a: Values, b: Values) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());


/** The top of the Design column: where the inputs came from (a variant version, the decided design or
 * unsaved), what changed, and the actions on them: save a version or a new variant, reset to the decided design,
 * undo the last load or reset. The saved variants open as a list over the inputs, to load one or tick several
 * to compare. The files live in projects/<id>/variants/ and are versioned with git. */
export const DesignBar = memo(function DesignBar() {
  const { project } = useProject();
  const { description, values, variants, variantsError, current, undo, undoLoad, history, undoStep, redoStep, complete, loadValues, resetValues, saveVersion, saveVariant, removeVariant } = useDesign();
  const { openCompare } = useCompare();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [list, setList] = useState(false);
  const [form, setForm] = useState<null | "version" | "variant">(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // a switch starts clean: no ticks, no open list or form from the last project
  useEffect(() => {
    setPicked([]);
    setOpen([]);
    setList(false);
    setForm(null);
  }, [project?.id]);
  // the list takes focus when it opens, and closes on Escape and on a click outside it
  useEffect(() => {
    if (!list) return;
    pop.current?.querySelector<HTMLElement>(".variant-name, input, button")?.focus();
    const out = (e: PointerEvent) => {
      if (!pop.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setList(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setList(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [list]);
  if (!project?.parametric || !description) return null;

  const defaults: Values = Object.fromEntries(description.params.map((p) => [p.key, p.default]));
  const cur = current && variants.find((x) => x.id === current.id);
  const curVersion = cur?.versions.find((x) => x.v === current!.v);
  const dirty = curVersion ? !same(complete(curVersion.values), values) : !same(defaults, values);
  const changed = description.params.filter((p) => values[p.key] !== p.default).length;
  const latest = (x: Variant) => x.versions[x.versions.length - 1];
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= 6 ? p : [...p, k]));
  const load = (v: Values, from: { id: string; v: number } | null, what: string) => {
    loadValues(v, from, what);
    setList(false);
  };

  const items = (): CompareItem[] =>
    picked.flatMap((k): CompareItem[] => {
      if (k === "current") return [{ key: "current", label: "Current inputs", sub: cur ? `${cur.name} v${current!.v}${dirty ? ", changed" : ""}` : dirty ? "not saved" : "the decided design", values }];
      if (k === "decided") return [{ key: "decided", label: "Decided design", sub: "build.py defaults", values: defaults }];
      const m = k.match(/^(.+)@(\d+)$/);
      const x = m && variants.find((y) => y.id === m[1]);
      const ver = x?.versions.find((y) => y.v === Number(m![2]));
      return x && ver ? [{ key: `variant:${x.id}@${ver.v}`, label: x.name, sub: `v${ver.v} · ${ver.message}`, values: ver.values }] : [];
    });
  // a tick whose variant or version is gone (deleted, renamed on disk) doesn't count
  const ticked = items().length;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (form === "variant") await saveVariant(name.trim(), message.trim());
      else await saveVersion(message.trim());
      setForm(null);
      setName("");
      setMessage("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "could not save");
    } finally {
      setBusy(false);
    }
  };

  const source = cur ? <><strong>{cur.name}</strong> v{current!.v}</> : changed ? <strong>Unsaved inputs</strong> : <strong>The decided design</strong>;
  const status = cur ? (dirty ? "changed since this version" : "saved") : changed ? `${changed} changed from the decided design` : "build.py's defaults";

  return (
    <div className="design-bar">
      <p className="design-now" role="status">
        <span className="design-source">{source}</span>
        <span className="muted">{status}</span>
      </p>
      {undo && (
        <p className="design-undo">
          {undo.what === "reset" ? "Reset to the decided design." : `Loaded ${undo.what}.`}{" "}
          <button className="link-button" onClick={undoLoad}>Undo</button>
        </p>
      )}
      <div className="design-actions">
        {cur && dirty && (
          <button className="text-button outlined" onClick={() => setForm(form === "version" ? null : "version")} title={`Save the inputs as version ${latest(cur).v + 1} of ${cur.name}`}>
            Save v{latest(cur).v + 1}
          </button>
        )}
        <button className="text-button outlined" onClick={() => setForm(form === "variant" ? null : "variant")}>Save as…</button>
        {changed > 0 && (
          <button className="text-button with-icon" onClick={resetValues} title="Set every input back to the decided design (can be undone)">
            <ResetIcon /> Reset
          </button>
        )}
        <span className="design-history">
          <button className="icon-button" disabled={!history.undo} onClick={undoStep} aria-label={history.undo ? `Undo ${history.undo}` : "Nothing to undo"} data-tip={history.undo ? `Undo ${history.undo} (${MOD}Z)` : "Nothing to undo"}><UndoIcon /></button>
          <button className="icon-button" disabled={!history.redo} onClick={redoStep} aria-label={history.redo ? `Redo ${history.redo}` : "Nothing to redo"} data-tip={history.redo ? `Redo ${history.redo} (${MOD}⇧Z)` : "Nothing to redo"}><RedoIcon /></button>
        </span>
        <button ref={trigger} className="text-button with-icon design-list-button" aria-expanded={list} aria-haspopup="dialog" onClick={() => setList(!list)}>
          Variants <span className="section-count">{variants.length}</span> <ChevronDownIcon size={14} />
        </button>
      </div>
      {form && (
        <form className="variants-form" onSubmit={(e) => { e.preventDefault(); if (form === "version" || name.trim()) submit(); }}>
          {form === "variant" && (
            <label>Name<input autoFocus name="variant-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Corner with a door" maxLength={80} /></label>
          )}
          <label>Note<input autoFocus={form === "version"} name="variant-note" autoComplete="off" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="what changed, e.g. deeper bench" maxLength={300} /></label>
          <div className="design-actions">
            <button className="text-button outlined" type="submit" disabled={busy || (form === "variant" && !name.trim())}>{busy ? "Saving…" : form === "variant" ? "Save variant" : `Save v${cur ? latest(cur).v + 1 : ""}`}</button>
            <button className="text-button" type="button" onClick={() => setForm(null)}>Cancel</button>
          </div>
          {error && <p className="field-note error" role="alert">{error}</p>}
        </form>
      )}
      {variantsError && <p className="banner error">{variantsError}</p>}
      {list && (
        <div className="variants-pop" ref={pop} role="dialog" aria-label="Variants">
          <div className="variants-pop-head">
            <span>Variants <span className="section-count">{variants.length}</span></span>
            <button className="icon-button small" aria-label="Close the variants" data-tip="Close (Esc)" onClick={() => { setList(false); trigger.current?.focus(); }}><CloseIcon size={14} /></button>
          </div>
          <div className="variants-pop-scroll">
            <ul className="variant-list" aria-label="Saved variants">
              {variants.map((x) => {
                const l = latest(x);
                const isOpen = open.includes(x.id);
                return (
                  <li key={x.id}>
                    <div className={`variant-row${cur?.id === x.id ? " current" : ""}`}>
                      <input type="checkbox" checked={picked.includes(`${x.id}@${l.v}`)} disabled={!picked.includes(`${x.id}@${l.v}`) && picked.length >= 6} onChange={() => toggle(`${x.id}@${l.v}`)} aria-label={`Compare ${x.name}, latest version`} />
                      <button className="variant-name link-button" onClick={() => load(l.values, { id: x.id, v: l.v }, `${x.name} v${l.v}`)} title={x.name}>{x.name}</button>
                      <button className="section-toggle variant-count" aria-expanded={isOpen} onClick={() => setOpen((o) => (isOpen ? o.filter((y) => y !== x.id) : [...o, x.id]))}
                        aria-label={`Versions of ${x.name}`}>
                        v{l.v} <span className={`caret${isOpen ? " open" : ""}`}><ChevronDownIcon size={12} /></span>
                      </button>
                      <button className="icon-button small" aria-label={`Delete ${x.name}`} data-tip="Delete" onClick={() => {
                        const n = x.versions.length;
                        if (window.confirm(`Delete the variant ${x.name} and its ${n === 1 ? "version" : `${n} versions`}? Once committed, git still has it.`)) removeVariant(x.id).catch((e) => setError(e instanceof ApiError ? e.message : "could not delete"));
                      }}><CloseIcon size={12} /></button>
                    </div>
                    {isOpen && (
                      <ol className="version-list" reversed>
                        {[...x.versions].reverse().map((ver) => (
                          <li key={ver.v} className={cur?.id === x.id && current!.v === ver.v ? "current" : undefined}>
                            <input type="checkbox" checked={picked.includes(`${x.id}@${ver.v}`)} disabled={!picked.includes(`${x.id}@${ver.v}`) && picked.length >= 6} onChange={() => toggle(`${x.id}@${ver.v}`)} aria-label={`Compare ${x.name} v${ver.v}`} />
                            <button className="link-button" onClick={() => load(ver.values, { id: x.id, v: ver.v }, `${x.name} v${ver.v}`)} title={`v${ver.v} ${ver.message}`}>
                              v{ver.v} {ver.message}
                            </button>
                            <span className="muted">{at(ver.at)}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ul>
            {!variants.length && <p className="field-note">No variants yet. Change some inputs and press Save as…; each later save adds a version.</p>}
            <p className="variants-also">Compare also</p>
            <ul className="variant-list">
              {[{ k: "current", label: "Current inputs" }, { k: "decided", label: "Decided design" }].map(({ k, label }) => (
                <li key={k} className="variant-row">
                  <input id={`cmp-${k}`} type="checkbox" checked={picked.includes(k)} disabled={!picked.includes(k) && picked.length >= 6} onChange={() => toggle(k)} />
                  <label htmlFor={`cmp-${k}`} className="variant-name">{label}</label>
                  {k === "decided" && dirty && <button className="link-button small" onClick={() => load(defaults, null, "the decided design")}>load</button>}
                </li>
              ))}
            </ul>
          </div>
          <div className="variants-foot">
            <button className="text-button outlined" disabled={ticked < 1} onClick={() => { openCompare(items()); setList(false); }}>
              Compare{ticked ? ` ${ticked}` : ""}
            </button>
            {picked.length > 0 && <button className="text-button" onClick={() => setPicked([])}>Untick all</button>}
            <span className="muted">{picked.length >= 6 ? "Up to six" : "Tick up to six"}</span>
          </div>
        </div>
      )}
    </div>
  );
});

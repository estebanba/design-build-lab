import { memo, useState } from "react";
import { ApiError } from "../../core/api";
import { useCompare } from "../compare/state";
import { useDesign } from "./state";
import { useProject } from "../project/state";
import { ChevronDownIcon, CloseIcon } from "../../ui/icons";
import type { CompareItem, Values, Variant } from "../../core/types";

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const whenOtherYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** a version's time; a date that can't be read (a hand-edited file) is shown as written, never thrown on */
const at = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (d.getFullYear() === new Date().getFullYear() ? when : whenOtherYear).format(d);
};
const same = (a: Values, b: Values) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());


/** Saved variants of the design (files in projects/<id>/variants/, versioned with git): load one, save the
 * current inputs as a new version or a new variant, and tick several (or versions) to compare them side by side. */
export const VariantsPanel = memo(function VariantsPanel() {
  const { project } = useProject();
  const { description, values, variants, variantsError, current, undo, undoLoad, complete, loadValues, saveVersion, saveVariant, removeVariant } = useDesign();
  const { openCompare } = useCompare();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [form, setForm] = useState<null | "version" | "variant">(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!project?.parametric || !description) return null;

  const defaults: Values = Object.fromEntries(description.params.map((p) => [p.key, p.default]));
  const cur = current && variants.find((x) => x.id === current.id);
  const curVersion = cur?.versions.find((x) => x.v === current!.v);
  const dirty = curVersion ? !same(complete(curVersion.values), values) : !same(defaults, values);
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k].slice(-6)));
  const latest = (x: Variant) => x.versions[x.versions.length - 1];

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
  const doCompare = () => {
    openCompare(items());
  };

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

  return (
    <div className="variants">
      <p className="variants-now">
        {cur ? <>Inputs from <strong>{cur.name}</strong> v{current!.v}</> : "Inputs not saved as a variant"}
        {dirty && <span className="muted">{cur ? " · changed since" : ""}</span>}
      </p>
      {undo && undo.what !== "reset" && (
        <p className="variants-undo" role="status">
          Loaded {undo.what}. <button className="link-button" onClick={undoLoad}>Undo</button>
          <span className="muted"> brings back the inputs before it</span>
        </p>
      )}
      <div className="variants-actions">
        {cur && <button className="text-button outlined" disabled={!dirty} onClick={() => setForm(form === "version" ? null : "version")} title={dirty ? `Save the inputs as version ${latest(cur).v + 1} of ${cur.name}` : "Nothing changed"}>Save version</button>}
        <button className="text-button outlined" onClick={() => setForm(form === "variant" ? null : "variant")}>Save as variant…</button>
      </div>
      {form && (
        <form className="variants-form" onSubmit={(e) => { e.preventDefault(); if (form === "version" || name.trim()) submit(); }}>
          {form === "variant" && (
            <label>Name<input autoFocus name="variant-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Corner with a door" maxLength={80} /></label>
          )}
          <label>Note<input autoFocus={form === "version"} name="variant-note" autoComplete="off" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="what changed, e.g. deeper bench" maxLength={300} /></label>
          <div className="variants-actions">
            <button className="text-button outlined" type="submit" disabled={busy || (form === "variant" && !name.trim())}>{busy ? "Saving…" : form === "variant" ? "Save variant" : `Save v${cur ? latest(cur).v + 1 : ""}`}</button>
            <button className="text-button" type="button" onClick={() => setForm(null)}>Cancel</button>
          </div>
          {error && <p className="field-note error" role="alert">{error}</p>}
        </form>
      )}
      {variantsError && <p className="banner error">{variantsError}</p>}
      <ul className="variant-list" aria-label="Variants to compare">
        {[{ k: "current", label: "Current inputs" }, { k: "decided", label: "Decided design" }].map(({ k, label }) => (
          <li key={k} className="variant-row">
            <input type="checkbox" checked={picked.includes(k)} onChange={() => toggle(k)} aria-label={`Compare ${label}`} />
            <span className="variant-name muted">{label}</span>
            {k === "decided" && dirty && <button className="link-button small" onClick={() => loadValues(defaults, null, "the decided design")}>load</button>}
          </li>
        ))}
        {variants.map((x) => {
          const l = latest(x);
          const isOpen = open.includes(x.id);
          return (
            <li key={x.id}>
              <div className={`variant-row${cur?.id === x.id ? " current" : ""}`}>
                <input type="checkbox" checked={picked.includes(`${x.id}@${l.v}`)} onChange={() => toggle(`${x.id}@${l.v}`)} aria-label={`Compare ${x.name}, latest version`} />
                <button className="variant-name link-button" onClick={() => loadValues(l.values, { id: x.id, v: l.v }, `${x.name} v${l.v}`)} title={`Load v${l.v}: ${l.message}`}>{x.name}</button>
                <button className="section-toggle variant-count" aria-expanded={isOpen} onClick={() => setOpen((o) => (isOpen ? o.filter((y) => y !== x.id) : [...o, x.id]))}
                  aria-label={`${x.versions.length} versions of ${x.name}`}>
                  v{l.v} <span className={`caret${isOpen ? " open" : ""}`}><ChevronDownIcon size={12} /></span>
                </button>
                <button className="icon-button small" aria-label={`Delete ${x.name}`} data-tip="Delete" onClick={() => {
                  if (window.confirm(`Delete the variant ${x.name} and its ${x.versions.length} version(s)? Once committed, git still has it.`)) removeVariant(x.id);
                }}><CloseIcon size={12} /></button>
              </div>
              {isOpen && (
                <ol className="version-list" reversed>
                  {[...x.versions].reverse().map((ver) => (
                    <li key={ver.v} className={cur?.id === x.id && current!.v === ver.v ? "current" : undefined}>
                      <input type="checkbox" checked={picked.includes(`${x.id}@${ver.v}`)} onChange={() => toggle(`${x.id}@${ver.v}`)} aria-label={`Compare ${x.name} v${ver.v}`} />
                      <button className="link-button" onClick={() => loadValues(ver.values, { id: x.id, v: ver.v }, `${x.name} v${ver.v}`)} title="Load this version into the inputs">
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
      {!variants.length && <p className="field-note">No variants yet. Change some inputs and press Save as variant; each later save adds a version.</p>}
      <div className="variants-actions variants-foot">
        <button className="text-button outlined" disabled={ticked < 1} onClick={doCompare}>
          Compare{ticked ? ` ${ticked}` : ""}
        </button>
        {picked.length > 0 && <button className="text-button" onClick={() => setPicked([])}>Untick all</button>}
      </div>
    </div>
  );
});

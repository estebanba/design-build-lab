import { useEffect, useState } from "react";
import { ChevronDownIcon } from "../components/icons";
import { useStore } from "../store";
import type { Param } from "../types";
import { ResetIcon } from "../components/icons";
import { showView } from "../components/Workspace";
import { COMPARE_VIEW } from "./VariantsPanel";

const num = new Intl.NumberFormat("en", { maximumFractionDigits: 3, useGrouping: false }); // 2305, as typed
const fmt = (v: number | string) => (typeof v === "number" ? num.format(v) : v);
const choiceLabel = (c: string) => c.replace(/x/g, " × ");
const readClosed = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/** One number input. Keeps what is typed until it is a number, then hands it on (the build follows). */
function NumberField({ p, value, onChange }: { p: Param; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(fmt(value));
  useEffect(() => setText(fmt(value)), [value]);
  const n = Number(text);
  const out = text.trim() === "" || !Number.isFinite(n)
    ? "a number"
    : (p.min != null && n < p.min) || (p.max != null && n > p.max)
      ? `${p.min} to ${p.max}`
      : null;
  return (
    <span className={`num-field${out ? " invalid" : ""}`}>
      <input
        id={`in-${p.key}`}
        name={p.key}
        autoComplete="off"
        aria-describedby={[p.unit && `unit-${p.key}`, out && `err-${p.key}`].filter(Boolean).join(" ") || undefined}
        type="number"
        inputMode="decimal"
        step={p.step}
        min={p.min ?? undefined}
        max={p.max ?? undefined}
        value={text}
        aria-invalid={!!out}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(v) && (p.min == null || v >= p.min) && (p.max == null || v <= p.max)) onChange(v);
        }}
        onBlur={() => out && setText(fmt(value))}
      />
      {p.unit && <span className="unit" id={`unit-${p.key}`}>{p.unit}</span>}
      {out && <span className="field-error" id={`err-${p.key}`} role="alert">{out}</span>}
    </span>
  );
}

/** The project's inputs, drawn from its build.py (WORKBENCH["params"]), grouped as there. */
export function InputsPanel() {
  const { description, values, setValue, resetValues, buildError, project, setCompare, dock } = useStore();
  const closedKey = `workbench.inputs.closed.${project?.id}`;
  const [closed, setClosed] = useState<string[]>(() => readClosed(closedKey));
  // the panel stays mounted across projects: read the closed groups again for the new one
  useEffect(() => setClosed(readClosed(closedKey)), [closedKey]);
  const [moreText, setMoreText] = useState(false);
  // "Decided values" can be taken back: the values before it, kept until the next change
  const [undo, setUndo] = useState<typeof values | null>(null);
  useEffect(() => setUndo(null), [project?.id]);
  const toggle = (g: string) => {
    const next = closed.includes(g) ? closed.filter((x) => x !== g) : [...closed, g];
    localStorage.setItem(closedKey, JSON.stringify(next));
    setClosed(next);
  };
  if (!project?.parametric) return <p className="panel-note">This project has no inputs: it is a model only.</p>;
  if (!description) return <p className="panel-note">Reading the inputs…</p>;
  const parts = description.parts ?? [];
  // group keys are "part/group", so the same group name can appear under two sub-projects
  const gkey = (p: { part?: string; group: string }) => `${p.part ?? ""}/${p.group}`;
  const groups = [...new Set(description.params.map(gkey))];
  const partTitle = (id: string) => parts.find((x) => x.id === id)?.title ?? "";
  const changed = description.params.filter((p) => values[p.key] !== p.default);
  return (
    <div className="inputs">
      <p className={`inputs-lead${moreText ? "" : " clamped"}`}>{description.summary}</p>
      {description.summary.length > 110 && (
        <button className="link-button inputs-more" onClick={() => setMoreText(!moreText)} aria-expanded={moreText}>
          {moreText ? "Less" : "More…"}
        </button>
      )}
      {buildError && <p className="banner error" role="alert">{buildError}</p>}
      <div className="inputs-bar">
        <span role="status">{changed.length ? `${changed.length} changed from the decided design` : "The decided design"}</span>
        {undo && !changed.length ? (
          <button className="text-button with-icon" onClick={() => { Object.entries(undo).forEach(([k, v]) => setValue(k, v)); setUndo(null); }}>
            <ResetIcon /> Undo the reset
          </button>
        ) : (
          <button className="text-button with-icon" disabled={!changed.length} onClick={() => { setUndo({ ...values }); resetValues(); }}
            title={changed.length ? "Set every input back to the decided design (can be undone)" : "Nothing changed"}>
            <ResetIcon /> Reset to decided values
          </button>
        )}
      </div>
      {groups.map((g, gi) => (
        <div key={g}>
        {parts.length > 0 && g.split("/")[0] !== (groups[gi - 1] ?? "").split("/")[0] && (
          <h3 className="inputs-part">{partTitle(g.split("/")[0])}</h3>
        )}
        <fieldset className={closed.includes(g) ? "closed" : undefined}>
          <legend>
            <button className="section-toggle" aria-expanded={!closed.includes(g)} onClick={() => toggle(g)}>
              <span className={`caret${closed.includes(g) ? "" : " open"}`}><ChevronDownIcon size={12} /></span>
              {g.split("/")[1]}
              {closed.includes(g) && (() => {
                const n = description.params.filter((p) => gkey(p) === g && values[p.key] !== p.default).length;
                return n ? <span className="muted"> · {n} changed</span> : null;
              })()}
            </button>
          </legend>
          {!closed.includes(g) && description.params.filter((p) => gkey(p) === g).map((p) => {
            const v = values[p.key];
            const isChanged = v !== p.default;
            return (
              <div key={p.key} className={`field${isChanged ? " changed" : ""}`}>
                <label htmlFor={`in-${p.key}`}>{p.label}{isChanged && <span className="sr-only"> (changed)</span>}</label>
                {p.type === "choice" ? (
                  <select id={`in-${p.key}`} name={p.key} value={String(v)} onChange={(e) => setValue(p.key, e.target.value)}>
                    {p.choices?.map((c) => <option key={c} value={c}>{choiceLabel(c)}</option>)}
                  </select>
                ) : (
                  <NumberField p={p} value={Number(v)} onChange={(n) => setValue(p.key, n)} />
                )}
                <span className="field-note">
                  {p.type === "choice" && (p.choices?.length ?? 0) > 1 && (
                    <button className="link-button compare-all" onClick={() => {
                      setCompare(p.choices!.map((c) => ({ key: `choice:${p.key}=${c}`, label: choiceLabel(c), sub: `${p.label}${c === p.default ? " (decided)" : ""}`, values: { ...values, [p.key]: c } })));
                      if (dock) showView(dock, COMPARE_VIEW);
                    }} title={`Build every ${p.label.toLowerCase()} with the other inputs as they are, side by side`}>
                      Compare all {p.choices!.length}
                    </button>
                  )}
                  {isChanged ? (
                    <button className="link-button" onClick={() => setValue(p.key, p.default)}>decided: {fmt(p.default)}</button>
                  ) : (
                    p.note
                  )}
                </span>
              </div>
            );
          })}
        </fieldset>
        </div>
      ))}
    </div>
  );
}

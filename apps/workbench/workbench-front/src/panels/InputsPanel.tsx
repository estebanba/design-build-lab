import { useEffect, useState } from "react";
import { ChevronDownIcon } from "../components/icons";
import { useStore } from "../store";
import type { Param } from "../types";
import { ResetIcon } from "../components/icons";

const fmt = (v: number | string) => (typeof v === "number" ? String(Math.round(v * 1000) / 1000) : v);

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
      {p.unit && <span className="unit">{p.unit}</span>}
      {out && <span className="field-error">{out}</span>}
    </span>
  );
}

/** The project's inputs, drawn from its build.py (WORKBENCH["params"]), grouped as there. */
export function InputsPanel() {
  const { description, values, setValue, resetValues, buildError, project } = useStore();
  const closedKey = `workbench.inputs.closed.${project?.id}`;
  const [closed, setClosed] = useState<string[]>(() => JSON.parse(localStorage.getItem(closedKey) ?? "[]"));
  const toggle = (g: string) => {
    const next = closed.includes(g) ? closed.filter((x) => x !== g) : [...closed, g];
    localStorage.setItem(closedKey, JSON.stringify(next));
    setClosed(next);
  };
  if (!project?.parametric) return <p className="panel-note">This project has no inputs: it is a model only.</p>;
  if (!description) return <p className="panel-note">Reading the inputs</p>;
  const parts = description.parts ?? [];
  // group keys are "part/group", so the same group name can appear under two sub-projects
  const gkey = (p: { part?: string; group: string }) => `${p.part ?? ""}/${p.group}`;
  const groups = [...new Set(description.params.map(gkey))];
  const partTitle = (id: string) => parts.find((x) => x.id === id)?.title ?? "";
  const changed = description.params.filter((p) => values[p.key] !== p.default);
  return (
    <div className="inputs">
      <p className="inputs-lead">{description.summary}</p>
      {buildError && <p className="banner error" role="alert">{buildError}</p>}
      <div className="inputs-bar">
        <span>{changed.length ? `${changed.length} changed from the decided design` : "The decided design"}</span>
        <button className="text-button with-icon" disabled={!changed.length} onClick={resetValues} title={changed.length ? undefined : "Nothing changed"}>
          <ResetIcon /> Decided values
        </button>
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
                <label htmlFor={`in-${p.key}`}>{p.label}</label>
                {p.type === "choice" ? (
                  <select id={`in-${p.key}`} value={String(v)} onChange={(e) => setValue(p.key, e.target.value)}>
                    {p.choices?.map((c) => <option key={c} value={c}>{c.replace("x", " × ")}</option>)}
                  </select>
                ) : (
                  <NumberField p={p} value={Number(v)} onChange={(n) => setValue(p.key, n)} />
                )}
                <span className="field-note">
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

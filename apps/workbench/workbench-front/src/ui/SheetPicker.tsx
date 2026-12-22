/** A picker for one view that shows one of several sheets (drawings, tables): a native select grouped by
 * sub-project, so a tile holds one kind of thing instead of a tab per sheet. */
export interface SheetOption { id: string; group: string; label: string }

/** "Shelves: cut list" → group "Shelves", label "Cut list"; a title without a prefix goes in the group given. */
export function splitTitle(title: string, fallback = ""): { group: string; label: string } {
  const i = title.indexOf(": ");
  if (i < 0) return { group: fallback, label: title };
  const label = title.slice(i + 2);
  return { group: title.slice(0, i), label: label.charAt(0).toUpperCase() + label.slice(1) };
}

export function SheetPicker({ id, label, options, value, onChange }: { id: string; label: string; options: SheetOption[]; value: string; onChange: (id: string) => void }) {
  const groups = [...new Set(options.map((o) => o.group))];
  const at = options.findIndex((o) => o.id === value);
  return (
    <div className="sheet-picker">
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map((g) =>
          g ? (
            <optgroup key={g} label={g}>
              {options.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </optgroup>
          ) : (
            options.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)
          ),
        )}
      </select>
      <span className="muted">{at + 1} of {options.length}</span>
      <button className="icon-button small" aria-label="Previous sheet" data-tip="Previous" disabled={at <= 0} onClick={() => onChange(options[at - 1].id)}>‹</button>
      <button className="icon-button small" aria-label="Next sheet" data-tip="Next" disabled={at >= options.length - 1} onClick={() => onChange(options[at + 1].id)}>›</button>
    </div>
  );
}

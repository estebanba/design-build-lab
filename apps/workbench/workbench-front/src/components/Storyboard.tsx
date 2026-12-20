import { Fragment, useMemo } from "react";
import { Iso } from "../viewer/iso";
import { storyboard } from "../viewer/concepts";

/** **bold** in a caption becomes <strong>. */
function Caption({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>))}</>;
}

/** A concept explained in a row of simple frames, one step each. */
export function Storyboard({ data }: { data: Record<string, any> }) {
  const frames = useMemo(() => {
    const fs = storyboard(data);
    return fs?.map((f) => {
      const iso = new Iso();
      f.draw(iso);
      return { ...f, ...iso.svg() };
    });
  }, [data]);
  if (!frames) return null;
  return (
    <figure className="storyboard">
      <ol className="frames">
        {frames.map((f, i) => (
          <li key={f.word} className="frame">
            <div className="frame-head">
              <span className="frame-n">{i + 1}</span>
              <span className="frame-word">{f.word}</span>
            </div>
            <svg viewBox={f.viewBox} role="img" aria-label={f.caption.replace(/\*\*/g, "")} dangerouslySetInnerHTML={{ __html: f.body }} />
            <p><Caption text={f.caption} /></p>
          </li>
        ))}
      </ol>
      <figcaption>{String(data.caption ?? "")}</figcaption>
    </figure>
  );
}

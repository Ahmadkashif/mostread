"use client";
import { type ComponentProps, useId } from "react";

export function Area({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"textarea">) {
  const id = useId();
  return <p data-part="field"><label htmlFor={id}>{label}</label><textarea id={id} rows={5} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />{hint && <small id={`${id}-hint`}>{hint}</small>}</p>;
}
export function Pick({ label, hint, options, ...input }: { label: string; hint?: string; options: readonly (readonly [string, string])[] } & ComponentProps<"select">) {
  const id = useId();
  return <p data-part="field"><label htmlFor={id}>{label}</label><select id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>{hint && <small id={`${id}-hint`}>{hint}</small>}</p>;
}
export function YesNo({ label, hint, name, value, onPick, busy }: { label: string; hint?: string; name: string; value?: "yes" | "no" | null; onPick: (v: "yes" | "no") => void; busy?: boolean }) {
  const id = useId();
  return <div role="group" aria-labelledby={id} className="yesno" data-name={name}><p id={id}>{label}</p>{hint && <small>{hint}</small>}<div>{(["yes", "no"] as const).map((v) => <button key={v} type="button" className="big" aria-pressed={value === v} disabled={busy} onClick={() => onPick(v)}>{v === "yes" ? "Yes" : "No"}</button>)}</div></div>;
}

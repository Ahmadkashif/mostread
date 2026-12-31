"use client";
import { useState } from "react";
import { exceptions, type Exception } from "@/engine/rule";
import ranks from "./ranks.json";

const total = ranks.reduce((n, r) => n + r.count, 0);
export function Cover() {
  const [n, setN] = useState(3), share = ranks.slice(0, n).reduce((s, r) => s + r.count, 0) / total;
  return (
    <div className="cover-play">
      <div><label htmlFor="first">Fix the first <output htmlFor="first">{n}</output></label><input id="first" type="range" min={1} max={ranks.length} value={n} onChange={(e) => setN(+e.target.value)} /><p><b>{Math.round(share * 100)}%</b> of downloads now open a file that has been fixed.</p></div>
      <ol>{ranks.map((r, i) => <li key={r.name} data-in={i < n || undefined}><span style={{ backgroundSize: `${(r.count / ranks[0].count) * 100}% 100%` }}>{r.name}</span><b>{r.count}</b></li>)}</ol>
    </div>
  );
}
export function Sorter() {
  const [k, setK] = useState<Exception>("archived"), [yes, setYes] = useState<Record<string, boolean>>({}), e = exceptions[k], left = e.ask.filter((_, i) => !yes[`${k}${i}`]).length;
  return (
    <div className="sorter"><fieldset><legend className="hidden">Exception</legend>{(Object.keys(exceptions) as Exception[]).map((x) => <label key={x}><input type="radio" name="ex" checked={x === k} onChange={() => setK(x)} /><span>{exceptions[x].name}</span></label>)}</fieldset>
      <div><fieldset><legend>All of this has to be true</legend>{e.ask.map((q, i) => <label key={`${k}${i}`}><input type="checkbox" checked={!!yes[`${k}${i}`]} onChange={(x) => setYes({ ...yes, [`${k}${i}`]: x.target.checked })} /> {q}</label>)}</fieldset><p role="status" data-fits={left === 0 || undefined}>{left ? "Not yet an exception. Unless every part is true, the document has to be fixed." : "The exception may fit. A named person decides, says why, and the log keeps it."}</p><details><summary>The rule&apos;s own words</summary><p>{e.words} (28 CFR {e.section})</p></details></div></div>
  );
}

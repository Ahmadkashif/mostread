import scores from "@/engine/scores.json";
/** Bars for the unseen files: ours, and the simple way. Every bar has its number. */
export const Scores = () => (
  <table className="scores"><caption>Agreement with the agencies&apos; own tags, 14 unseen files</caption><thead><tr><th scope="col">Part</th><th scope="col">Mostread</th><th scope="col">Simple way</th></tr></thead>
    <tbody>{scores.unseen.map((r) => <tr key={r.part}><th scope="row">{r.part}</th>{([["ours", r.ours], ["plain", r.simple]] as const).map(([k, v]) => <td key={k} data-of={k}><span style={{ width: `${v}%` }} aria-hidden="true" /><b>{v}%</b></td>)}</tr>)}</tbody></table>
);

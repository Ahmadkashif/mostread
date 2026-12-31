"use client";
import { useState } from "react";
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
/** What the same pages cost elsewhere, at public prices. It says what each price leaves out. */
export function Bill({ town }: { town: number }) {
  const [n, setN] = useState(500);
  return (
    <section className="bill"><div><h2>What other ways cost</h2><p data-part="field"><label htmlFor="pages">Pages to fix: <output htmlFor="pages">{n.toLocaleString("en-US")}</output></label><input id="pages" type="range" min={50} max={5000} step={50} value={n} onChange={(e) => setN(+e.target.value)} /></p><p>Someone else&apos;s people doing the work is a different thing from a tool that you use. With Mostread you spend your own time on each page.</p></div>
      <table><thead><tr><th scope="col">Way</th><th scope="col">Public price</th><th scope="col">For {n.toLocaleString("en-US")} pages</th></tr></thead><tbody>
        <tr><th scope="row"><a href="https://accessible.org/services/pdf-remediation/">People at a service, Accessible.org</a></th><td>$4 to $11.50 a page for most files</td><td>{usd(n * 4)} to {usd(n * 11.5)}</td></tr>
        <tr><th scope="row"><a href="https://casocomply.com/pricing">Automatic service, CASO Comply</a></th><td>$0.30 a page, no person checks at this price</td><td>{usd(n * 0.3)}</td></tr>
        <tr><th scope="row">Mostread, Town plan</th><td>${town} a month</td><td>{usd(town)} each month, and your time</td></tr></tbody></table><p><small>Prices seen in web search results in December 2026. Ask each company for its own.</small></p></section>
  );
}

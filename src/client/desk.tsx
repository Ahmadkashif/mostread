"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Result } from "@/engine/check-list";
import type { Edit } from "@/engine/edit";
import type { Block, Kind } from "@/engine/layout";
import { kinds } from "@/engine/kinds";
import type { Said } from "@/engine/read";
import { family, short } from "@/ui/words";
import { Checks } from "./checks";
import { Listen } from "./listen";
import { PdfPage } from "./pdf-page";
import { send } from "./send";
import type { Share } from "./checks";

export type PageView = { page: number; width: number; height: number; scan: boolean; blocks: Block[]; seenBy: string | null };
export type DeskPaper = { id: string; name: string; title: string; lang: string; status: string; source: "read" | "tags"; hasTags: boolean; sourceWhy: string; checks: Result[]; before: Result[]; said: Said[]; reasons: Record<string, string>; changes: number; approvedBy: string | null; approvedAt: string | null; remark: string; remarkBy: string; remarkAt: string | null; notes: string[]; link: Share };
const needsWords = (b: Block) => (b.kind === "Figure" || b.kind === "Field") && !b.alt;
const tabs = [["pages", "Pages"], ["listen", "Listen"], ["check", "Check and approve"]] as const; type Tab = (typeof tabs)[number][0];

export function Desk({ paper: p, pages: first, canWrite, langs }: { paper: DeskPaper; pages: PageView[]; canWrite: boolean; langs: [string, string][] }) {
  const router = useRouter(), [pages, setPages] = useState(first), [tab, setTab] = useState<Tab>("pages"), [at, setAt] = useState(0), [pick, setPick] = useState<string | null>(null), [busy, setBusy] = useState(false), [say, setSay] = useState(""), [bad, setBad] = useState(""), [left, setLeft] = useState(p.changes), [checks, setChecks] = useState(p.checks), [said, setSaid] = useState(p.said), [scan, setScan] = useState<{ n: number; page: number } | null>(null), panel = useRef<HTMLDivElement>(null);
  const locked = p.status === "approved" || !canWrite, page = pages[at], block = page.blocks.find((b) => b.id === pick) ?? null, url = `/api/papers/${p.id}/pdf?original&view`, scans = pages.filter((x) => x.scan).map((x) => x.page), todo = useMemo(() => pages.flatMap((x) => x.blocks.filter(needsWords).map((b) => ({ page: x.page, id: b.id }))), [pages]);
  useEffect(() => { setPages(first); setChecks(p.checks); setSaid(p.said); setLeft(p.changes); }, [first, p]);
  useEffect(() => { const h = () => { const t = window.location.hash.slice(1); if (tabs.some(([k]) => k === t)) setTab(t as Tab); }; h(); window.addEventListener("hashchange", h); return () => window.removeEventListener("hashchange", h); }, []);
  const show = (t: Tab) => { setTab(t); window.history.replaceState(null, "", `#${t}`); };
  const run = async (f: () => Promise<string | void>) => { if (busy) return; setBusy(true); setBad(""); setSay(""); try { setSay((await f()) ?? ""); } catch (e) { setBad((e as Error).message); } finally { setBusy(false); } };
  const put = (n: PageView) => { setPages((o) => o.map((x) => (x.page === n.page ? n : x))); setChecks([]); setSaid([]); };
  const edit = (e: Edit, done: string) => run(async () => { const o = await send<{ page: PageView }>(`/api/papers/${p.id}/edit`, { page: at, edit: e }); put(o.page); setLeft((n) => n + 1); return done; });
  const go = (n: number, id: string | null = null) => { setAt(n); setPick(id); show("pages"); };
  const choose = (id: string) => { setPick(id); setSay(""); setBad(""); if (window.matchMedia("(max-width: 63.99rem)").matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest" })); };
  const build = async () => { const o = await send<{ checks: Result[]; said: Said[] }>(`/api/papers/${p.id}/build`); setChecks(o.checks); setSaid(o.said); };
  const read = () => run(async () => { const { readScan } = await import("./scan"); setScan({ n: 0, page: scans[0] }); try { const got = await readScan(url, scans, (n, pg) => setScan({ n, page: pg })), words = got.flatMap((g) => g.words); if (!words.length) throw new Error("No words were found on the scanned pages. If they are photos, there is nothing to read. If they are text, scan them again, straighter and darker."); for (let i = 0; i < got.length; i += 5) { const o = await send<{ pages: PageView[] }>(`/api/papers/${p.id}/words`, { pages: got.slice(i, i + 5) }); o.pages.forEach(put); } const low = words.filter((w) => w.sure < 70).length; router.refresh(); return `${words.length} words read.${low ? ` ${low} were hard to read, so compare them with the page.` : ""}`; } finally { setScan(null); } });
  return (
    <div className="desk" aria-busy={busy}>
      <div className="desk-tabs" role="tablist" aria-label="Steps">{tabs.map(([k, t]) => <button key={k} id={`tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls="step" tabIndex={tab === k ? 0 : -1} onClick={() => show(k)} onKeyDown={(e) => { const i = tabs.findIndex(([x]) => x === k), j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -1; if (tabs[j]) { show(tabs[j][0]); document.getElementById(`tab-${tabs[j][0]}`)?.focus(); } }}>{t}</button>)}</div>
      <div id="step" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "pages" && <>
          <div className="desk-bar">
            {pages.length > 1 && <div className="pager"><button type="button" disabled={at === 0} onClick={() => go(at - 1)}>Previous page</button><label>Page <select value={at} onChange={(e) => go(+e.target.value)}>{pages.map((x) => <option key={x.page} value={x.page}>{x.page + 1}{x.blocks.some(needsWords) ? ", needs words" : x.scan ? ", scan" : ""}</option>)}</select> of {pages.length}</label><button type="button" disabled={at === pages.length - 1} onClick={() => go(at + 1)}>Next page</button></div>}
            {!locked && <button type="button" disabled={busy || !left} onClick={() => run(async () => { const o = await send<{ page: PageView; what: string; left: number }>(`/api/papers/${p.id}/undo`); put(o.page); setAt(o.page.page); setLeft(o.left); return `Undone: ${o.what}.`; })}>Undo{left > 0 && ` (${left})`}</button>}
            {todo.length > 0 && <button type="button" className="need" onClick={() => { const i = todo.findIndex((t) => t.id === pick), t = todo[(i + 1) % todo.length]; go(t.page, t.id); }}>{todo.length} {todo.length === 1 ? "part needs" : "parts need"} words</button>}
            <p role="status">{scan ? `Reading page ${scan.page + 1} on this device, ${Math.round(scan.n * 100)}%` : busy ? "Working" : say}</p><p role="alert">{bad}</p>
          </div>
          <div className="desk-work">
            <PdfPage url={url} page={at} width={page.width} height={page.height}>
              {page.blocks.map((b, i) => <button key={b.id} type="button" className="part" data-of={family(b.kind)} data-on={b.id === pick || undefined} data-need={needsWords(b) || undefined} aria-pressed={b.id === pick} aria-label={`${i + 1}, ${short[b.kind]}: ${(b.text || b.alt || "no words").slice(0, 60)}`} style={{ left: `${(b.box[0] / page.width) * 100}%`, top: `${(b.box[1] / page.height) * 100}%`, width: `calc(${(Math.max(8, b.box[2] - b.box[0]) / page.width) * 100}% + 6px)`, height: `calc(${(Math.max(8, b.box[3] - b.box[1]) / page.height) * 100}% + 6px)` }} onClick={() => choose(b.id)}><span aria-hidden="true">{i + 1}</span></button>)}
            </PdfPage>
            <div className="desk-side" ref={panel}>
              {page.scan ? <section className="scan-box"><h2>This page is a picture of text</h2><p>A screen reader finds nothing here. This browser can read the words. The page itself stays on this device while it is read, and only the words are sent.</p>{!locked && <button type="button" className="main" disabled={busy} onClick={read}>{scans.length > 1 ? `Read the ${scans.length} scanned pages` : "Read the words"}</button>}{scan && <progress max={1} value={scan.n} aria-label="Reading" />}<p><small>It reads printed English. Handwriting and other languages need a new file from the program that made it.</small></p></section>
                : block ? <Part key={`${block.id}-${block.kind}-${block.items.length}`} id={p.id} block={block} index={page.blocks.indexOf(block)} count={page.blocks.length} page={at} locked={locked} busy={busy} edit={edit} close={() => setPick(null)} />
                : <section><h2>{page.blocks.length} parts, in the order they are read</h2>{page.blocks.length === 0 && <p>There is nothing on this page.</p>}{!locked && page.blocks.length > 0 && <p>Compare with the page. Choose a part to change it.</p>}</section>}
              {!page.scan && <ol className="order">{page.blocks.map((b) => <li key={b.id}><button type="button" data-of={family(b.kind)} aria-pressed={b.id === pick} onClick={() => choose(b.id)}><b>{short[b.kind]}</b> <span>{b.kind === "Figure" || b.kind === "Field" ? b.alt || "Needs words" : b.text.replace(/\n/g, ", ").slice(0, 90)}</span></button></li>)}</ol>}
              {!locked && !page.scan && <div className="row">{page.seenBy ? <p>Looked at by {page.seenBy}</p> : <button type="button" disabled={busy} onClick={() => run(async () => { await send(`/api/papers/${p.id}`, { seen: at }, "PATCH"); setPages((o) => o.map((x) => (x.page === at ? { ...x, seenBy: "you" } : x))); if (at < pages.length - 1) setAt(at + 1); setPick(null); return "Marked."; })}>{at < pages.length - 1 ? "This page is right, next" : "This page is right"}</button>}</div>}
            </div>
          </div>
          <details className="source"><summary>{p.source === "tags" ? "These parts came from the file's own tags" : "These parts were read from the page"}</summary><p>{p.sourceWhy}</p>{!locked && <><p>Starting again throws away the changes made here.</p><div className="row"><button type="button" disabled={busy} onClick={() => { if (window.confirm("Read the page again and lose the changes?")) void run(async () => { await send(`/api/papers/${p.id}/again`, { from: "fresh" }); setPick(null); router.refresh(); return "Read again from the page."; }); }}>Read the page again</button>{p.hasTags && <button type="button" disabled={busy} onClick={() => { if (window.confirm("Go back to the file's own tags and lose the changes?")) void run(async () => { await send(`/api/papers/${p.id}/again`, { from: "tags" }); setPick(null); router.refresh(); return "Now using the file's own tags."; }); }}>Use the file&apos;s own tags</button>}</div></>}{p.notes.length > 0 && <ul>{p.notes.map((n) => <li key={n}>{n}</li>)}</ul>}</details>
        </>}
        {tab === "listen" && <Listen said={said} lang={p.lang} build={build} open={(n) => go(n)} canWrite={canWrite} pages={pages.length} />}
        {tab === "check" && <Checks p={p} checks={checks} build={build} open={(n) => go(n)} canWrite={canWrite} langs={langs} pictures={pages.some((x) => x.blocks.some((b) => b.kind === "Figure"))} />}
      </div>
    </div>
  );
}

/** One part of the page and everything that can be changed about it. */
function Part({ id, block: b, index, count, page, locked, busy, edit, close }: { id: string; block: Block; index: number; count: number; page: number; locked: boolean; busy: boolean; edit: (e: Edit, done: string) => Promise<void>; close: () => void }) {
  const [alt, setAlt] = useState(b.alt ?? ""), [lines, setLines] = useState<string[] | null>(null), [bad, setBad] = useState(""), hasField = b.items.some((i) => i < 0), options = (Object.keys(kinds) as Kind[]).filter((k) => (b.kind === "Field" ? k === "Field" : k !== "Field" && !(hasField && !["Table", "P"].includes(k)))), rows = b.rows?.filter((r) => r.every((c) => c.head)).length ?? 0, cols = b.rows && b.rows.length > rows ? Math.min(...b.rows.slice(rows).map((r) => { const i = r.findIndex((c) => !c.head); return i < 0 ? 0 : i; })) : 0;
  const describe = b.kind === "Figure" ? { label: "What does the picture show?", hint: "Say what a reader needs from it. If it says nothing, choose Decoration above." } : b.kind === "Field" ? { label: "What goes in this field?", hint: "Use the words printed beside it, such as Name of applicant." } : b.kind === "Table" ? { label: "What is the table about? (optional)", hint: "One short line is enough." } : null;
  return (
    <section className="part-box" data-of={family(b.kind)}>
      <div className="part-head"><h2>Part {index + 1}: {short[b.kind].toLowerCase()}</h2><button type="button" className="quiet" onClick={close}>Close</button></div>
      {b.text && b.kind !== "Table" && <blockquote>{b.text.length > 320 ? `${b.text.slice(0, 320)}...` : b.text}</blockquote>}
      {b.rows && <div className="mini" tabIndex={0} role="region" aria-label="The table as it will be read"><table><tbody>{b.text.split("\n").slice(0, 12).map((r, y) => <tr key={y}>{r.split(" | ").map((c, x) => (b.rows![y]?.[x]?.head ? <th key={x} scope={y < rows ? "col" : "row"}>{c}</th> : <td key={x}>{c}</td>))}</tr>)}</tbody></table></div>}
      {!locked && <>
        <p data-part="field"><label htmlFor="kind">This part is</label><select id="kind" value={b.kind} disabled={busy || options.length === 1} onChange={(e) => edit({ do: "kind", id: b.id, kind: e.target.value as Kind }, `Now ${kinds[e.target.value as Kind].toLowerCase()}.`)}>{options.map((k) => <option key={k} value={k}>{kinds[k]}</option>)}</select></p>
        {describe && <form onSubmit={(e) => { e.preventDefault(); void edit({ do: "alt", id: b.id, alt }, "Words saved."); }}><p data-part="field"><label htmlFor="alt">{describe.label}</label><textarea id="alt" rows={3} maxLength={2000} value={alt} onChange={(e) => setAlt(e.target.value)} aria-describedby="alt-hint" /><small id="alt-hint">{describe.hint}</small></p><button type="submit" className="main" disabled={busy || alt.trim() === (b.alt ?? "")}>Save words</button></form>}
        {b.rows && <form className="row heads" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void edit({ do: "heads", id: b.id, rows: +f.get("rows")!, cols: +f.get("cols")! }, "Heading cells saved."); }}><label>Heading rows <input name="rows" type="number" min={0} max={b.rows.length} defaultValue={rows} /></label><label>Heading columns <input name="cols" type="number" min={0} max={9} defaultValue={cols} /></label><button type="submit" disabled={busy}>Set headings</button></form>}
        <div className="row"><button type="button" disabled={busy || index === 0} onClick={() => edit({ do: "move", id: b.id, to: index - 1 }, "Read earlier now.")}>Read earlier</button><button type="button" disabled={busy || index === count - 1} onClick={() => edit({ do: "move", id: b.id, to: index + 1 }, "Read later now.")}>Read later</button>{b.kind !== "Field" && <button type="button" disabled={busy || index === count - 1} onClick={() => edit({ do: "join", id: b.id }, "Joined.")}>Join with the next part</button>}{b.kind !== "Table" && b.kind !== "Field" && b.text && !lines && <button type="button" disabled={busy} onClick={async () => { setBad(""); try { const r = await fetch(`/api/papers/${id}/lines?page=${page}&block=${encodeURIComponent(b.id)}`), o = await r.json() as { lines: string[]; error?: string }; if (!r.ok) throw new Error(o.error ?? "The lines could not be read. Try again."); if (o.lines.length < 2) setBad("This part has only one line."); else setLines(o.lines); } catch (e) { setBad((e as Error).message); } }}>Split</button>}</div>
        <p role="alert">{bad}</p>
        {lines && <div className="split"><p>Where does the second part start?</p><ol>{lines.map((l, i) => <li key={i}>{i === 0 ? <span>{l}</span> : <button type="button" disabled={busy} onClick={() => edit({ do: "split", id: b.id, after: i }, "Split in two.")}>{l}</button>}</li>)}</ol><button type="button" className="quiet" onClick={() => setLines(null)}>Don&apos;t split</button></div>}
      </>}
      {locked && b.alt && <p>Words given: {b.alt}</p>}
      {b.why && <p><small>Why: {b.why}.</small></p>}
    </section>
  );
}

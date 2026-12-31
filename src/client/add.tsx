"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { send } from "./send";

/** Adds PDFs, one after another, and says what happened to each. */
export function AddPapers() {
  const router = useRouter(), input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), [now, setNow] = useState<{ n: number; of: number; name: string } | null>(null), [done, setDone] = useState(0), [left, setLeft] = useState<string[]>([]);
  const add = async (files: File[]) => {
    if (now || !files.length) return; setLeft([]); setDone(0); const bad: string[] = []; let ok = 0;
    for (const [i, f] of files.entries()) { setNow({ n: i + 1, of: files.length, name: f.name }); const d = new FormData(); d.set("file", f); try { const o = await send<{ papers: unknown[]; left: string[] }>("/api/papers", d); ok += o.papers.length; bad.push(...o.left); setDone(ok); } catch (e) { bad.push(`${f.name}: ${(e as Error).message}`); } router.refresh(); }
    setNow(null); setLeft(bad); if (input.current) input.current.value = "";
  };
  return (
    <div className="add" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); }}>
      <label htmlFor="pdfs">Add PDFs, or a ZIP of them</label><input ref={input} id="pdfs" type="file" accept=".pdf,.zip,application/pdf,application/zip" multiple disabled={!!now} onChange={(e) => void add([...(e.target.files ?? [])])} />
      <small>Up to 60 MB and 400 pages each. You can drop them here too.</small>
      <p role="status">{now ? `Sending ${now.n} of ${now.of}: ${now.name}` : done ? `${done} added.` : ""}</p>{left.length > 0 && <div role="alert"><p>Not added:</p><ul>{left.map((t) => <li key={t}>{t}</li>)}</ul></div>}
    </div>
  );
}
export function AddReport() {
  const router = useRouter(), [say, setSay] = useState(""), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  return <div className="add"><label htmlFor="report">Add a download report</label><input id="report" type="file" accept=".csv,.tsv,.txt,.xlsx,.log,.gz" disabled={busy} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); setBad(""); setSay(""); const d = new FormData(); d.set("file", f); try { const o = await send<{ found: number; total: number; from: string; note: string }>("/api/report", d); setSay(`${o.found.toLocaleString("en-US")} PDFs with ${o.total.toLocaleString("en-US")} downloads, counted from "${o.from}".${o.note ? ` ${o.note}` : ""}`); router.refresh(); } catch (x) { setBad((x as Error).message); } finally { setBusy(false); e.target.value = ""; } }} /><small>CSV or Excel from Google Analytics or your website, or a web server log.</small><p role="status">{busy ? "Counting" : say}</p><p role="alert">{bad}</p></div>;
}
/** Looks again while files are being read. */
export function Again({ on }: { on: boolean }) { const router = useRouter(); useEffect(() => { if (!on) return; const t = setInterval(() => router.refresh(), 2500); return () => clearInterval(t); }, [on, router]); return null; }

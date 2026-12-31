"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { linkFor, type Result, rules } from "@/engine/check-list";
import { Do, ShareLink } from "./account-forms";
import type { DeskPaper } from "./desk";
import { send } from "./send";

export type Share = { url: string; expiresAt: string; openedAt: string | null } | null;
const never = ["pictures", "fields"], words = { pass: "Passed", fail: "Needs work", person: "You decide", none: "Not in this file" };
const Sign = ({ s }: { s: Result["state"] }) => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d={{ pass: "M3 9.5L7.5 14L15 4.5", fail: "M4 4L14 14M14 4L4 14", person: "M9 9A3 3 0 1 0 8.99 9M3 16Q3 11.5 9 11.5T15 16", none: "M4 9H14" }[s]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export function Checks({ p, checks, build, open, canWrite, langs, pictures }: { p: DeskPaper; checks: Result[]; build: () => Promise<void>; open: (page: number) => void; canWrite: boolean; langs: [string, string][]; pictures: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [bad, setBad] = useState(""), [note, setNote] = useState(""), [reasons, setReasons] = useState(p.reasons), [read, setRead] = useState(false), [seen, setSeen] = useState(false), [title, setTitle] = useState(p.title), [lang, setLang] = useState(p.lang), done = p.status === "approved";
  useEffect(() => { if (checks.length || busy || bad || !canWrite || done) return; setBusy(true); build().catch((e: Error) => setBad(e.message)).finally(() => setBusy(false)); }, [checks, busy, bad, canWrite, done, build]);
  const act = async (f: () => Promise<void>) => { setBusy(true); setBad(""); setNote(""); try { await f(); } catch (e) { setBad((e as Error).message); } finally { setBusy(false); } };
  const fails = checks.filter((c) => c.state === "fail"), blocked = fails.filter((c) => never.includes(c.id) || (reasons[c.id] ?? "").trim().length < 5), was = p.before.filter((c) => c.state === "fail").length, list = (["fail", "person", "pass", "none"] as const).map((s) => [s, checks.filter((c) => c.state === s)] as const).filter(([, c]) => c.length);
  return (
    <div className="checks">
      <div>
        {done ? <section className="done"><h2>Approved by {p.approvedBy} on {day(p.approvedAt!)}</h2><p>This file won&apos;t change. To change it, open the document again and approve the new one. This one stays in the list of earlier approved files.</p><p className="row"><a className="button" href={`/api/papers/${p.id}/pdf`} download>Download the fixed PDF</a><a href={`/api/papers/${p.id}/pdf?original`} download>The original</a>{canWrite && <Do path={`/api/papers/${p.id}/approve`} method="DELETE">Open it again</Do>}</p></section>
          : <form className="facts-form" onSubmit={(e) => { e.preventDefault(); void act(async () => { await send(`/api/papers/${p.id}`, { title, lang }, "PATCH"); await build(); router.refresh(); setNote("Saved."); }); }}><p data-part="field"><label htmlFor="title">Title, read first when the file opens</label><input id="title" value={title} maxLength={200} required disabled={!canWrite} onChange={(e) => setTitle(e.target.value)} /></p><p data-part="field"><label htmlFor="lang">Language</label><select id="lang" value={lang} disabled={!canWrite} onChange={(e) => setLang(e.target.value)}>{!langs.some(([k]) => k === lang) && <option value={lang}>{lang}</option>}{langs.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></p><button type="submit" disabled={busy || !canWrite || (title === p.title && lang === p.lang)}>Save</button></form>}
        <p role="status">{busy ? "Making the fixed file and checking it" : note}</p><p role="alert">{bad}</p>{bad && !checks.length && <button type="button" onClick={() => setBad("")}>Try again</button>}
        {list.map(([s, c]) => <section key={s} className="check-group" data-state={s}><h2>{words[s]}{s !== "none" && <span> {c.length}</span>}</h2><ul>{c.map((x) => { const r = rules.find((y) => y.id === x.id)!; return (
          <li key={x.id}><Sign s={x.state} /><div><h3>{r.name}</h3><p>{x.found}. {s !== "pass" && s !== "none" && r.why} <a href={linkFor(r.wcag)}>WCAG {r.wcag}</a></p>
            {s === "fail" && x.pages.length > 0 && <p className="row">{x.pages.slice(0, 8).map((n) => <button key={n} type="button" onClick={() => open(n)}>Go to page {n + 1}</button>)}</p>}
            {s === "fail" && !done && (never.includes(x.id) ? <p><strong>This has to be fixed before anyone can approve.</strong></p> : <p data-part="field"><label htmlFor={`why-${x.id}`}>Can&apos;t fix it here? Say why, and what you will do</label><textarea id={`why-${x.id}`} rows={2} maxLength={500} disabled={!canWrite} value={reasons[x.id] ?? ""} onChange={(e) => setReasons({ ...reasons, [x.id]: e.target.value })} /></p>)}
            {done && p.reasons[x.id] && <p>Reason given: {p.reasons[x.id]}</p>}</div></li>); })}</ul></section>)}
      </div>
      <aside>
        {checks.length > 0 && <p className="was">Before: <b>{was}</b> of {rules.length} checks failed. Now: <b>{fails.length}</b>.</p>}
        {!done && canWrite && checks.length > 0 && <form className="approve" onSubmit={(e) => { e.preventDefault(); void act(async () => { await send(`/api/papers/${p.id}/approve`, { order: read, pictures: seen, reasons }); router.refresh(); }); }}>
          <h2>Approve</h2><label><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} /> I read or listened to the whole document, and the order makes sense.</label>{pictures && <label><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /> The words for each picture say what a reader needs.</label>}
          {blocked.length > 0 && <p>{blocked.length} {blocked.length === 1 ? "check still needs" : "checks still need"} work or a reason.</p>}<button type="submit" className="main" disabled={busy || blocked.length > 0 || !read || (pictures && !seen)}>Approve this file</button><p><small>Your name and today&apos;s date go in the log. This is your word that you looked, not a certificate.</small></p><p><a href={`/api/papers/${p.id}/pdf`} download>Download the draft to try it first</a></p></form>}
        {checks.length > 0 && <section className="try"><h2>Ask someone who uses a screen reader</h2><p>They get the file and one box for an answer. No account needed.</p>{canWrite ? <ShareLink kind="paper" id={p.id} link={p.link} /> : p.link && <p>{p.link.url}</p>}{p.remark && <blockquote><p>{p.remark}</p><footer>{p.remarkBy}, {day(p.remarkAt!)}</footer></blockquote>}</section>}
      </aside>
    </div>
  );
}

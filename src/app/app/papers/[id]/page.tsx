import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Do } from "@/client/account-forms";
import { Again } from "@/client/add";
import { Desk } from "@/client/desk";
import { PileForm } from "@/client/pile";
import { exceptions } from "@/engine/rule";
import { askOwner, canDelete } from "@/product/finished";
import { stateOf } from "@/product/state";
import { proofOf, versionsOf } from "@/product/versions";
import { langs, openPaper, resume } from "@/product/papers";
import { Oops } from "@/server/errors";
import { pageWorkspace } from "@/server/page";
import { standing } from "@/server/plans";
import { getShare } from "@/server/share";
import { dayOf } from "@/server/zone";
import { num, pct, plural, sayDay } from "@/ui/words";
export const metadata: Metadata = { title: "Document" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ws = await pageWorkspace(), { id } = await params; resume(ws.data, ws.id);
  let o: ReturnType<typeof openPaper>; try { o = openPaper(ws.data, id); } catch (e) { if (e instanceof Oops && e.status === 404) notFound(); throw e; }
  const { paper: p, pages } = o, canWrite = standing(ws.id).state !== "ended", versions = versionsOf(ws.data, id), aside = p.status !== "approved" && (p.pile === "exception" || p.pile === "down");
  const desk = (p.status === "ready" || p.status === "approved") && pages.length > 0 && <Desk canWrite={canWrite} langs={Object.entries(langs)} pages={pages} paper={{ id: p.id, name: p.name, title: p.title, lang: p.lang, status: p.status, source: p.source, hasTags: !!p.has_tags, sourceWhy: p.source_why, checks: p.checks, before: p.before, said: p.said, reasons: p.reasons, changes: p.changes, approvedBy: p.approved_by, approvedAt: p.approved_at && dayOf(ws, p.approved_at), remark: p.remark, remarkBy: p.remark_by, remarkAt: p.remark_at && dayOf(ws, p.remark_at), notes: p.facts.notes, link: getShare(ws, "paper", p.id) }} />;
  return (
    <>
      <p className="back"><Link href="/app">All documents</Link></p>
      <header className="paper-head"><div><h1>{p.title || p.name}</h1><p>{p.name}, {plural(p.pages, "page")}. {p.count == null ? "Not in a download report." : `${num(p.count)} downloads. This and the ones above it cover ${pct(p.share)}.`} <b>{p.status === "reading" ? "Being read" : stateOf(p)}.</b></p></div>
        {p.status !== "approved" && canWrite && <details open={aside || (!p.pile && p.hint.pile !== "fix") || undefined} key={`${p.pile}`}><summary>{p.pile === "exception" && p.exception ? `${exceptions[p.exception].name}, 28 CFR ${exceptions[p.exception].section}` : p.pile === "down" ? "To be taken down" : p.pile === "fix" ? "To be fixed" : p.hint.pile === "fix" ? "Does it have to be fixed?" : "This one may not need fixing"}</summary>{p.pile ? <p>Decided by {p.pile_by} on {sayDay(dayOf(ws, p.pile_at!))}.{p.exception_note && ` ${p.exception_note}`}</p> : <p>{p.hint.why}</p>}<PileForm id={p.id} pile={p.pile} exception={p.exception} note={p.exception_note} /></details>}</header>
      <Again on={p.status === "reading"} />
      {p.status === "reading" && <p role="status">The pages are being read. This takes a few seconds, longer for a long document. You can leave this page.</p>}
      {p.status === "failed" && <div role="alert"><p>{p.error}</p><p>The file was not changed. <a href={`/api/papers/${p.id}/pdf?original`} download>Download it again</a></p></div>}
      {desk && (aside ? <details className="anyway"><summary>Work on it anyway</summary>{desk}</details> : desk)}
      {versions.length > 0 && <section className="versions" aria-labelledby="earlier"><h2 id="earlier">Earlier approved files</h2><p>Each one is kept as it was approved, so you can show which file you had on a certain day. They count in your storage.{ws.role !== "owner" && ` ${askOwner(ws, "delete them")}`}</p><ul>{versions.map((v) => { const proof = proofOf(v); return <li key={v.id}><a href={`/api/versions/${v.id}`} download>Approved by {v.approved_by} on {sayDay(dayOf(ws, v.approved_at))}</a> {canWrite && ws.role === "owner" && <Do path={`/api/versions/${v.id}`} method="DELETE" confirm={`Delete the file approved on ${sayDay(dayOf(ws, v.approved_at))}? You can't get it back.`}>Delete</Do>}
        {!proof ? <p>Check results were not kept.</p> : <><p>{plural(proof.passed, "check")} passed{proof.failed.length ? `, ${proof.failed.length} failed and approved with a reason:` : ", none failed."}</p>{proof.failed.length > 0 && <ul>{proof.failed.map((c) => <li key={c.name}>{c.name}. {c.found}. Reason given: {c.reason}</li>)}</ul>}</>}</li>; })}</ul></section>}
      {canWrite && <p className="end">{!canDelete(ws, p) ? <>This document was approved, so its files are kept as proof. {askOwner(ws)}</> : <Do path={`/api/papers/${p.id}`} method="DELETE" confirm={`Delete ${p.name} and its fixed file from here? Your website is not touched.`} then="/app">Delete this document</Do>}</p>}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { AddPapers, AddReport, Again } from "@/client/add";
import { exceptions } from "@/engine/rule";
import { stateOf } from "@/product/state";
import { listPapers, resume } from "@/product/papers";
import { pageWorkspace } from "@/server/page";
import { standing } from "@/server/plans";
import { num, pct, plural } from "@/ui/words";
export const metadata: Metadata = { title: "Documents" };

const views = { all: "All", todo: "To do", approved: "Approved", aside: "Not fixing" } as const, SIZE = 100;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ws = await pageWorkspace(); resume(ws.data, ws.id);
  const q = await searchParams, show = (typeof q.show === "string" && q.show in views ? q.show : "all") as keyof typeof views, l = listPapers(ws.data), aside = (p: (typeof l.papers)[number]) => p.status !== "approved" && (p.pile === "exception" || p.pile === "down"), inView = { all: () => true, todo: (p) => p.status !== "approved" && !aside(p), approved: (p) => p.status === "approved", aside } satisfies Record<string, (p: (typeof l.papers)[number]) => boolean>;
  const list = l.papers.filter(inView[show]), last = Math.max(1, Math.ceil(list.length / SIZE)), at = Math.min(last, Math.max(1, Number(q.page) || 1)), top = l.papers[0]?.count ?? 0, todo = l.papers.filter(inView.todo), next = todo.find((p) => p.status === "ready"), canWrite = standing(ws.id).state !== "ended", first = l.papers.length === 0;
  const soon = todo.filter((p) => p.count).slice(0, 5), gain = l.total ? soon.reduce((n, p) => n + p.count!, 0) / l.total : 0;
  return (
    <>
      <div className="list-head"><div><h1>{first ? "Start with your files" : l.total ? `${pct(l.covered)} of downloads now open an approved file` : "Your documents"}</h1>
        {first ? <p>Add the PDFs on your website, and the report that says how often each one was opened. You get them back in order, the most opened first.</p> : l.total > 0 ? <><div className="cover" role="img" aria-label={`${pct(l.covered)} covered`}><span style={{ width: `${l.covered * 100}%` }} /></div><p>{soon.length > 0 ? `Fix the next ${soon.length} and you add ${pct(gain)}.` : "Every document in the report has a decision."}{l.missing.length > 0 && <> <Link href="/app/report">{plural(l.missing.length, "PDF")} in your report {l.missing.length === 1 ? "is" : "are"} not here yet</Link>.</>}</p></> : <p>Add a download report to see which ones people open. Until then they are in order of name.</p>}
        {next && <p><Link className="button" href={`/app/papers/${next.id}`}>Work on {next.title || next.name}</Link></p>}</div>
        {canWrite && <div className="adds"><AddPapers />{!l.report && <AddReport />}</div>}</div>
      <Again on={l.papers.some((p) => p.status === "reading")} />
      {!first && <><nav className="views" aria-label="Which documents">{Object.entries(views).map(([k, t]) => <Link key={k} href={k === "all" ? "/app" : `/app?show=${k}`} aria-current={k === show ? "page" : undefined}>{t} <span>{l.papers.filter(inView[k as keyof typeof views]).length}</span></Link>)}</nav>
        {list.length === 0 ? <p>Nothing here yet.</p> : <ol className="ranked" start={(at - 1) * SIZE + 1}>{list.slice((at - 1) * SIZE, at * SIZE).map((p) => (
          <li key={p.id} data-state={p.status === "approved" ? "approved" : aside(p) ? "aside" : p.status}>
            <div className="ranked-name"><Link href={`/app/papers/${p.id}`} style={{ backgroundSize: `${top && p.count ? Math.max(2, (p.count / top) * 100) : 0}% 100%` }}>{p.title || p.name}</Link><small>{p.title ? `${p.name}, ` : ""}{p.pages ? plural(p.pages, "page") : ""}{p.facts.scans.length > 0 && ", a scan"}</small></div>
            <p className="ranked-count">{p.count == null ? <small>{l.report ? "Not in the report" : ""}</small> : <><b>{num(p.count)}</b> {p.count === 1 ? "download" : "downloads"}</>}</p>
            <p className="ranked-state"><b>{p.status === "reading" ? "Being read" : stateOf(p)}</b> <small>{p.status === "failed" ? p.error : p.status === "approved" ? `${p.approved_by}` : p.pile === "exception" && p.exception ? `${exceptions[p.exception].name}, ${p.pile_by}` : p.pile === "down" ? p.pile_by : p.status === "ready" ? p.hint.why : ""}</small></p>
          </li>))}</ol>}
        {last > 1 && <nav className="row" aria-label="Pages">{at > 1 && <Link href={`/app?show=${show}&page=${at - 1}`}>Previous</Link>}<span>Page {at} of {last}</span>{at < last && <Link href={`/app?show=${show}&page=${at + 1}`}>Next</Link>}</nav>}</>}
    </>
  );
}

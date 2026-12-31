import type { Metadata } from "next";
import Link from "next/link";
import { exceptions } from "@/engine/rule";
import { logOf, stateOf } from "@/product/state";
import { pageWorkspace } from "@/server/page";
import { num, pct, plural, sayDay } from "@/ui/words";
export const metadata: Metadata = { title: "Log" };

export default async function Page() {
  const ws = await pageWorkspace(), l = logOf(ws), done = l.entries.filter((p) => p.status === "approved"), aside = l.entries.filter((p) => p.status !== "approved" && (p.pile === "exception" || p.pile === "down")), open = l.entries.length - done.length - aside.length;
  return (
    <>
      <h1>Log</h1>
      <p>What was fixed, what was not, who decided and why. Keep it with your records, or hand it to the board.</p>
      {l.entries.length === 0 ? <p>There is nothing in it yet. <Link href="/app">Add your first documents</Link></p> : <>
        <p className="row"><a className="button" href="/api/log?as=pdf" download>Log as PDF</a><a className="button light" href="/api/log?as=xlsx" download>Log as Excel</a>{done.length > 0 && <a className="button light" href="/api/log?as=zip" download>{done.length === 1 ? "The approved file" : `All ${done.length} approved files`} and the log</a>}</p>
        <section className="log"><h2>{plural(done.length, "document")} approved{l.total > 0 && `, ${pct(l.covered)} of downloads`}</h2>{done.length === 0 && <p>None yet.</p>}<ul>{done.map((p) => <li key={p.id}><h3><Link href={`/app/papers/${p.id}`}>{p.title}</Link></h3><p>Approved by {p.approved_by} on {sayDay(p.approved_at!)}. {plural(p.checks.filter((c) => c.state === "pass").length, "check")} passed by machine, {p.checks.filter((c) => c.state === "person").length} confirmed by a person{p.checks.some((c) => c.state === "fail") ? `, ${p.checks.filter((c) => c.state === "fail").length} explained` : ""}.{p.count != null && ` ${num(p.count)} downloads.`}</p>{p.remark && <blockquote><p>{p.remark}</p><footer>{p.remark_by}, who tried it on {sayDay(p.remark_at!)}</footer></blockquote>}</li>)}</ul></section>
        <section className="log"><h2>{plural(aside.length, "document")} we decided not to fix</h2>{aside.length === 0 && <p>None.</p>}<ul>{aside.map((p) => <li key={p.id}><h3><Link href={`/app/papers/${p.id}`}>{p.title || p.name}</Link></h3><p>{stateOf(p)}{p.exception && p.pile === "exception" ? `: ${exceptions[p.exception].name}, 28 CFR ${exceptions[p.exception].section}` : ""}. Decided by {p.pile_by} on {sayDay(p.pile_at!)}. {p.exception_note}</p></li>)}</ul></section>
        <p>{open > 0 ? <Link href="/app?show=todo">{plural(open, "document")} still to do</Link> : "Nothing left to do."}</p></>}
    </>
  );
}

import type { Metadata } from "next";
import { RemarkForm } from "@/client/remark";
import type { Said } from "@/engine/read";
import { fixedPdf, type Paper } from "@/product/papers";
import { db } from "@/server/db";
import { pageShare } from "@/server/page";
import { Logo } from "@/ui/logo";
import { plural } from "@/ui/words";
export const metadata: Metadata = { title: "Try this document", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The words of the finished file as a plain web page, in the same order as the file. */
function Words({ said }: { said: Said[] }) {
  const out: React.ReactNode[] = []; let items: string[] = [];
  const flush = (k: number) => { if (items.length) out.push(<ul key={`l${k}`}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>); items = []; };
  said.forEach((s, i) => { if (s.kind === "item") { items.push(s.say); return; } if (s.kind === "list") return; flush(i); out.push(s.kind === "heading" ? <h3 key={i}>{s.say.replace(/^Heading \d\. /, "")}</h3> : <p key={i}>{s.say}</p>); }); flush(said.length); return <>{out}</>;
}
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, v = await pageShare<Paper>("paper", token), p = v.row, contact = (db().prepare("select contact from place where workspace_id = ?").get(v.workspaceId) as { contact: string } | undefined)?.contact; let ready = true; try { fixedPdf(v.workspaceId, p); } catch { ready = false; }
  const said = JSON.parse(p.draft_said) as Said[];
  return (
    <><header className="top"><Logo /></header><main id="main" className="try-page">
      <h1>{p.title || p.name}</h1><p>From {v.workspaceName}. {p.status === "approved" ? "This is the fixed file." : "This is a draft, not the final file."} You are asked to try it with your own screen reader or other tool, and to say how it went.</p>
      {ready ? <p><a className="button" href={`/api/shared/${token}`} download>Download the PDF, {plural(p.pages, "page")}</a></p> : <p>The file is being changed right now. Come back later.</p>}
      <section aria-labelledby="say"><h2 id="say">How did it go?</h2><p>For example: could you move by heading, was anything missing, was anything read in the wrong order?</p><RemarkForm token={token} />{contact && <p>Need this document another way? {contact}</p>}</section>
      {ready && said.length > 0 && <details><summary>Read the words here</summary><div lang={p.lang}><Words said={said} /></div></details>}
    </main></>
  );
}

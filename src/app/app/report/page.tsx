import type { Metadata } from "next";
import { Do } from "@/client/account-forms";
import { AddPapers, AddReport } from "@/client/add";
import { askOwner, canDelete } from "@/product/finished";
import { approvedNames, finishedBy, keptReports } from "@/product/reports";
import { listPapers } from "@/product/papers";
import { pageWorkspace } from "@/server/page";
import { standing } from "@/server/plans";
import { dayOf } from "@/server/zone";
import { num, plural, sayDay } from "@/ui/words";
export const metadata: Metadata = { title: "Download report" };

export default async function Page() {
  const ws = await pageWorkspace(), l = listPapers(ws.data), canWrite = standing(ws.id).state !== "ended", r = l.report, found = l.papers.filter((p) => p.count).length, names = approvedNames(ws.id), proof = r ? finishedBy(names, r) : null, earlier = keptReports(ws, names), mayDelete = canDelete(ws, { finished_at: "yes" });
  return (
    <>
      <h1>Download report</h1>
      <div className="two"><div>
        {r ? <><p><b>{r.name}</b>, added by {r.by_name} on {sayDay(dayOf(ws, r.created_at))}. {num(l.total)} downloads, counted from &quot;{r.counted}&quot;.{r.note && ` ${r.note}`}</p>{proof?.finished_at && <p>This report lists an approved document, so it stays as proof when you add newer ones.{!mayDelete && ` ${askOwner(ws)}`}</p>}{canWrite && canDelete(ws, proof!) && <Do path={`/api/report/${r.id}`} method="DELETE" confirm={`Delete ${r.name}? The report added before it is used again, if there is one.`}>Delete this report</Do>}</> : <p>No report yet.</p>}
        {canWrite && <AddReport />}
        {earlier.length > 0 && <details><summary>{plural(earlier.length, "earlier report")} kept</summary><p>We keep the newest five reports, and every report that lists an approved document.{!mayDelete && ` ${askOwner(ws, "delete them")}`}</p><ul>{earlier.map((x) => <li key={x.id}>{x.name}, added by {x.by_name} on {sayDay(dayOf(ws, x.created_at))}. {canWrite && mayDelete && <Do path={`/api/report/${x.id}`} method="DELETE" confirm={`Delete ${x.name} from ${sayDay(dayOf(ws, x.created_at))}? It lists an approved document.`}>Delete</Do>}</li>)}</ul></details>}
        <details><summary>Where do I get one?</summary><dl><dt>Google Analytics 4</dt><dd>Reports, Engagement, Events, file_download. Add the file name or link URL as a second column, then share and download the CSV. Google counts downloads only when enhanced measurement is on.</dd><dt>Your website company</dt><dd>Ask for &quot;document downloads or views, by file, for the last 12 months, as CSV or Excel&quot;.</dd><dt>A web server</dt><dd>Ask for the access log. Only the lines for PDFs are counted, and visitors&apos; addresses are not kept.</dd></dl></details>
      </div>
      {r && <section aria-labelledby="miss"><h2 id="miss">{l.missing.length ? `${plural(l.missing.length, "PDF")} in the report, not added here` : "Every PDF in the report is here"}</h2><p>{found} of your {l.papers.length} documents were found in it by file name.</p>{l.missing.length > 0 && <><div className="mini" tabIndex={0} role="region" aria-label="PDFs not added"><table><thead><tr><th scope="col">Address</th><th scope="col">Downloads</th></tr></thead><tbody>{l.missing.slice(0, 200).map((m) => <tr key={m.path}><td>{m.path}</td><td>{num(m.count)}</td></tr>)}</tbody></table></div>{l.missing.length > 200 && <p>The Excel log has the other {num(l.missing.length - 200)}.</p>}{canWrite && <AddPapers />}</>}</section>}</div>
    </>
  );
}

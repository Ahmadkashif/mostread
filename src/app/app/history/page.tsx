import type { Metadata } from "next";
import { history } from "@/server/audit";
import { pageWorkspace } from "@/server/page";
import { dayOf } from "@/server/zone";
import { sayDay } from "@/ui/words";
export const metadata: Metadata = { title: "History" };

const words: Record<string, string> = {
  "workspace.zone": "changed the time zone",
  "document.added": "added a document", "document.changed": "changed the title or language", "page.changed": "changed a page", "page.undone": "undid a change", "document.read": "read a document again", "scan.read": "read a scan", "document.sorted": "decided what to do with a document", "document.approved": "approved a document", "document.reopened": "opened an approved document again", "document.deleted": "deleted a document", "version.deleted": "deleted an earlier approved file", "document.tried": "tried a document", "report.added": "added a download report", "report.deleted": "deleted a download report", "place.changed": "changed the size or contact",
};
const say = (v: string | null) => (v ? (v.length > 240 ? `${v.slice(0, 240)}...` : v) : "nothing");
export default async function Page() {
  const ws = await pageWorkspace(), rows = history(ws.id, { count: 200 }).sort((a, b) => b.at.localeCompare(a.at)).map((h) => ({ ...h, day: dayOf(ws, h.at) })), days = [...new Set(rows.map((h) => h.day))];
  return (
    <>
      <h1>History</h1>
      <p>Who changed what, newest first. This page shows the last 200 changes. The export holds all of them.</p>
      {days.map((d) => <section key={d} className="day"><h2>{sayDay(d)}</h2><ul>{rows.filter((h) => h.day === d).map((h) => <li key={h.id}><b>{h.user_name}</b> {words[h.action] ?? h.action.replace(/[._]/g, " ")}{h.subject && `: ${h.subject}`}{(h.before || h.after) && <small>{h.before ? `From ${say(h.before)} to ${say(h.after)}` : say(h.after)}</small>}</li>)}</ul></section>)}
    </>
  );
}

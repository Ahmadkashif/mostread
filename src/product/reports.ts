import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CantCount, nameKey, readReport, type Row } from "../engine/rank.ts";
import { bodies, type Body } from "../engine/rule.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import type { Workspace } from "../server/workspace.ts";
import { assertCanDelete, type Finished } from "./finished.ts";
import { place, type ReportRow, setPlace } from "./papers.ts";

/** The names of the documents that were approved once. Read it once and pass it on: a workspace can hold thousands of documents. */
export const approvedNames = (workspaceId: string) => new Map((db().prepare("select name, finished_at from paper where workspace_id = ? and finished_at is not null").all(workspaceId) as { name: string; finished_at: string }[]).map((p) => [nameKey(p.name), p.finished_at]));
/** Marked when the report lists a document that was approved once. We keep no copy of the report's file, so it can't be made again as it was, and newer reports don't push it out. */
export const finishedBy = (names: Map<string, string>, report: ReportRow): Finished => { for (const x of JSON.parse(report.rows) as Row[]) { const at = names.get(nameKey(x.path)); if (at) return { finished_at: at }; } return { finished_at: null }; };

export async function addReport(ws: Workspace, file: File) {
  let r: ReturnType<typeof readReport>; try { r = readReport(new Uint8Array(await file.arrayBuffer())); } catch (e) { if (e instanceof CantCount) throw new Oops(400, e.message); throw e; }
  const rows = r.rows.slice(0, 20000), total = rows.reduce((n, x) => n + x.count, 0), row = ws.data.insert<ReportRow>("report", { id: randomUUID(), name: file.name.replace(/[\u0000-\u001f]/g, "").slice(0, 200) || "report", kind: r.kind, counted: r.from, rows, total, note: r.note, by_name: ws.userName });
  const names = approvedNames(ws.id);
  for (const old of ws.data.list<ReportRow>("report", { desc: true }).slice(5)) if (!finishedBy(names, old).finished_at) ws.data.remove("report", old.id);
  ws.record("report.added", row.name, null, `${rows.length} PDFs, ${total.toLocaleString("en-US")} downloads, counted from "${r.from}"`); return { found: rows.length, total, from: r.from, note: r.note };
}
/** The reports before the one in use that stay because they list an approved document. */
export const keptReports = (ws: Pick<Workspace, "data">, names: Map<string, string>) => ws.data.list<ReportRow>("report", { desc: true }).slice(1).filter((r) => finishedBy(names, r).finished_at);
export function removeReport(ws: Workspace, id: string) { const r = ws.data.get<ReportRow>("report", id, "That report"); assertCanDelete(ws, finishedBy(approvedNames(ws.id), r), "This report lists an approved document, so it is kept as proof."); ws.data.remove("report", id); ws.record("report.deleted", r.name); }
export const PlaceIn = z.object({ body: z.enum(Object.keys(bodies) as [Body]), contact: z.string().trim().max(200) }).partial();
export function changePlace(ws: Workspace, g: z.infer<typeof PlaceIn>) { const was = place(ws.data), now = setPlace(ws.data, g); ws.record("place.changed", null, `${bodies[was.body].name}${was.contact ? `, ${was.contact}` : ""}`, `${bodies[now.body].name}${now.contact ? `, ${now.contact}` : ""}`); return { body: now.body, contact: now.contact }; }

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CantCount, nameKey, readReport, type Row } from "../engine/rank.ts";
import { bodies, type Body } from "../engine/rule.ts";
import { Oops } from "../server/errors.ts";
import type { Workspace } from "../server/workspace.ts";
import { assertCanDelete, type Finished } from "./finished.ts";
import { type Paper, place, type ReportRow, setPlace } from "./papers.ts";

/** Marked when the report lists a document that was approved once. We keep no copy of the report's file, so it can't be made again as it was, and newer reports don't push it out. */
export function finishedBy(ws: Pick<Workspace, "data">, report: ReportRow): Finished {
  const names = new Map(ws.data.list<Paper>("paper", { limit: 6000 }).filter((p) => p.finished_at).map((p) => [nameKey(p.name), p.finished_at]));
  return { finished_at: (JSON.parse(report.rows) as Row[]).map((x) => names.get(nameKey(x.path))).find(Boolean) ?? null };
}

export async function addReport(ws: Workspace, file: File) {
  let r: ReturnType<typeof readReport>; try { r = readReport(new Uint8Array(await file.arrayBuffer())); } catch (e) { if (e instanceof CantCount) throw new Oops(400, e.message); throw e; }
  const rows = r.rows.slice(0, 20000), total = rows.reduce((n, x) => n + x.count, 0), row = ws.data.insert<ReportRow>("report", { id: randomUUID(), name: file.name.replace(/[\u0000-\u001f]/g, "").slice(0, 200) || "report", kind: r.kind, counted: r.from, rows, total, note: r.note, by_name: ws.userName });
  for (const old of ws.data.list<ReportRow>("report", { desc: true }).slice(5)) if (!finishedBy(ws, old).finished_at) ws.data.remove("report", old.id);
  ws.record("report.added", row.name, null, `${rows.length} PDFs, ${total.toLocaleString("en-US")} downloads, counted from "${r.from}"`); return { found: rows.length, total, from: r.from, note: r.note };
}
/** The reports before the one in use that stay because they list an approved document. */
export const keptReports = (ws: Pick<Workspace, "data">) => ws.data.list<ReportRow>("report", { desc: true }).slice(1).filter((r) => finishedBy(ws, r).finished_at);
export function removeReport(ws: Workspace, id: string) { const r = ws.data.get<ReportRow>("report", id, "That report"); assertCanDelete(ws, finishedBy(ws, r), "This report lists an approved document, so it is kept as proof."); ws.data.remove("report", id); ws.record("report.deleted", r.name); }
export const PlaceIn = z.object({ body: z.enum(Object.keys(bodies) as [Body]), contact: z.string().trim().max(200) }).partial();
export function changePlace(ws: Workspace, g: z.infer<typeof PlaceIn>) { const was = place(ws.data), now = setPlace(ws.data, g); ws.record("place.changed", null, `${bodies[was.body].name}${was.contact ? `, ${was.contact}` : ""}`, `${bodies[now.body].name}${now.contact ? `, ${now.contact}` : ""}`); return { body: now.body, contact: now.contact }; }

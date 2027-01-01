import type { Result } from "../engine/check.ts";
import type { Row } from "../engine/rank.ts";
import type { Workspace } from "../server/workspace.ts";
import { dayOf, today } from "../server/zone.ts";
import { type Listed, listPapers, type Paper, place } from "./papers.ts";

export const pileWords = { fix: "Fix", exception: "An exception applies", down: "Take down" } as const;
export const stateOf = (p: Pick<Listed, "status" | "pile">) => (p.status === "approved" ? "Approved" : p.status === "failed" ? "Could not be read" : p.pile === "exception" ? "Exception" : p.pile === "down" ? "Take down" : "Not finished");
/** A paper in the log. Its times are days here, in the workspace's own zone. */
export type Entry = Listed & { checks: Result[]; reasons: Record<string, string> };
/** `made` and the report's `on` are days too. */
export type Log = { body: string; contact: string; made: string; report: { name: string; from: string; on: string } | null; total: number; covered: number; entries: Entry[]; missing: Row[] };
export function logOf(ws: Workspace): Log {
  const l = listPapers(ws.data), day = (at: string | null) => at && dayOf(ws, at), all = new Map(ws.data.list<Paper>("paper", { limit: 6000 }).map((p) => [p.id, p]));
  return { body: ws.name, contact: place(ws.data).contact, made: today(ws), report: l.report ? { name: l.report.name, from: l.report.counted, on: dayOf(ws, l.report.created_at) } : null, total: l.total, covered: l.covered, missing: l.missing, entries: l.papers.map((p) => { const x = all.get(p.id)!; return { ...p, pile_at: day(p.pile_at), approved_at: day(p.approved_at), remark_at: day(p.remark_at), checks: x.status === "approved" ? JSON.parse(x.approved_checks) as Result[] : [], reasons: JSON.parse(x.reasons) as Record<string, string> }; }) };
}

import { type Result, rules } from "../engine/check-list.ts";
import { Oops } from "../server/errors.ts";
import { deleteFile, readFile } from "../server/files.ts";
import type { Scoped } from "../server/scoped.ts";
import type { Workspace } from "../server/workspace.ts";
import { dayOf } from "../server/zone.ts";
import { askOwner } from "./finished.ts";
import type { Paper } from "./papers.ts";

/** A file that was approved before its document was opened again. */
export type Version = { id: string; paper_id: string; file_id: string; approved_by: string; approved_at: string; checks: string | null; reasons: string | null };
const it = "That approved file";

export const versionsOf = (d: Scoped, paperId: string) => d.list<Version>("version", { where: { paper_id: paperId }, order: "approved_at", desc: true });
/** What the checks found and the reasons given then. Null when an older version of the app did not keep them. */
export function proofOf(v: Version) {
  if (!v.checks) return null;
  const all = JSON.parse(v.checks) as Result[], reasons = JSON.parse(v.reasons ?? "{}") as Record<string, string>;
  return { passed: all.filter((c) => c.state === "pass").length, failed: all.filter((c) => c.state === "fail").map((c) => ({ name: rules.find((r) => r.id === c.id)?.name ?? c.id, found: c.found, reason: reasons[c.id] ?? "" })) };
}
/** Keeps the approved file, with who approved it and when, what the checks found and the reasons given, before the document is changed again. */
export function keepVersion(d: Scoped, p: Paper) { if (p.approved_id) d.insert("version", { paper_id: p.id, file_id: p.approved_id, approved_by: p.approved_by ?? "", approved_at: p.approved_at ?? p.updated_at, checks: p.approved_checks, reasons: p.reasons }); }

export function versionPdf(ws: Workspace, id: string) {
  const v = ws.data.get<Version>("version", id, it), p = ws.data.get<Paper>("paper", v.paper_id);
  return { bytes: new Uint8Array(readFile(ws.id, v.file_id).data), name: `${p.name.replace(/\.pdf$/i, "")} approved ${dayOf(ws, v.approved_at)}.pdf` };
}
export function removeVersion(ws: Workspace, id: string) {
  const v = ws.data.get<Version>("version", id, it), p = ws.data.get<Paper>("paper", v.paper_id);
  if (ws.role !== "owner") throw new Oops(403, `This file was approved, so it is kept as proof. ${askOwner(ws)}`, "owner_only");
  ws.data.remove("version", id);
  deleteFile(ws.id, v.file_id);
  ws.record("version.deleted", p.name, `Approved by ${v.approved_by} on ${dayOf(ws, v.approved_at)}`);
}

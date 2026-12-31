import { unzipSync } from "fflate";
import { z } from "zod";
import { type Result, type RuleId, rules } from "../engine/check.ts";
import { CantEdit, edit as change, type Edit, linesIn } from "../engine/edit.ts";
import { type Block, kinds } from "../engine/layout.ts";
import { match, type Row } from "../engine/rank.ts";
import { type Body, type Exception, exceptions, hint, type Hint } from "../engine/rule.ts";
import { type Facts, type SheetOut, unpack } from "../engine/run.ts";
import type { Said } from "../engine/read.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import { deleteFile, readFile, saveFile } from "../server/files.ts";
import { assertRoom } from "../server/plans.ts";
import { type Scoped, scoped } from "../server/scoped.ts";
import type { Workspace } from "../server/workspace.ts";
import { addWords, buildPdf, readPdf } from "./engine.ts";
import { assertCanDelete } from "./finished.ts";
import { keepVersion, versionsOf } from "./versions.ts";

export type Paper = {
  id: string; workspace_id: string; name: string; status: "reading" | "ready" | "approved" | "failed"; error: string | null; original_id: string; work_id: string; title: string; lang: string; pages: number;
  source: "read" | "tags"; source_why: string; has_tags: number; facts: string; before: string; made: string | null; pile: "fix" | "exception" | "down" | null; pile_by: string | null; pile_at: string | null; exception: Exception | null; exception_note: string;
  draft_id: string | null; draft_checks: string; draft_said: string; approved_id: string | null; finished_at: string | null; approved_by: string | null; approved_at: string | null; approved_checks: string; reasons: string; remark: string; remark_by: string; remark_at: string | null; created_at: string; updated_at: string;
};
export type Sheet = { id: string; paper_id: string; page: number; width: number; height: number; scan: number; blocks: string; drawn: string; seen_by: string | null };
export type ReportRow = { id: string; name: string; kind: string; counted: string; rows: string; total: number; note: string; by_name: string; created_at: string };
type Place = { id: string; body: Body; contact: string };
export const langs = { "en-US": "English", "es-US": "Spanish", zh: "Chinese", vi: "Vietnamese", tl: "Tagalog", ko: "Korean", ru: "Russian", ht: "Haitian Creole", pt: "Portuguese", fr: "French", de: "German", hmn: "Hmong", so: "Somali" } as const;
const it = "That document", list = <T>(s: string) => JSON.parse(s) as T;

export const place = (d: Scoped): Place => d.list<Place>("place")[0] ?? { id: "", body: "small", contact: "" };
export const setPlace = (d: Scoped, given: Partial<Omit<Place, "id">>): Place => { const p = place(d); return p.id ? d.update<Place>("place", p.id, given) : d.insert<Place>("place", { body: p.body, contact: p.contact, ...given }); };

/** Adds PDFs, or a ZIP of them. They are read in the background. */
export async function addPapers(ws: Workspace, file: File): Promise<{ papers: { id: string; name: string }[]; left: string[] }> {
  const given: { name: string; bytes: Uint8Array }[] = [], left: string[] = [], bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let size = 0, n = 0; try { const z = unzipSync(bytes, { filter: (f) => { if (f.name.endsWith("/") || /(^|\/)(__MACOSX|\.)/.test(f.name)) return false; if (!/\.pdf$/i.test(f.name)) { left.push(`${f.name}: not a PDF`); return false; } size += f.originalSize; n++; if (n > 200 || size > 300e6) { left.push(`${f.name}: over the limit for one ZIP`); return false; } return true; } }); for (const [name, b] of Object.entries(z)) given.push({ name: name.split("/").pop()!, bytes: b }); }
    catch { throw new Oops(400, "This ZIP can't be opened. Make it again, or add the PDFs one by one."); }
    if (!given.length) throw new Oops(400, "There are no PDFs in this ZIP.");
  } else given.push({ name: file.name, bytes });
  const papers: { id: string; name: string }[] = [];
  for (const g of given) try {
    assertRoom(ws.id, "documents"); const f = await saveFile(ws.id, ws.userId, g, ["application/pdf"]), p = ws.data.insert<Paper>("paper", { name: f.name, original_id: f.id, work_id: f.id }); ws.record("document.added", f.name); papers.push({ id: p.id, name: p.name }); void queue(ws.id, p.id);
  } catch (e) { if (given.length === 1 || !(e instanceof Oops)) throw e; left.push(`${g.name}: ${e.message}`); }
  return { papers, left };
}

const running = new Map<string, Promise<void>>();
/** Reads a document once, however often it is asked for. */
export function queue(workspaceId: string, id: string, from: "auto" | "tags" | "fresh" = "auto"): Promise<void> {
  const now = running.get(id); if (now) return now;
  const work = (async () => { const d = scoped(workspaceId); try { const p = d.find<Paper>("paper", id); if (!p) return; const out = await readPdf(new Uint8Array(readFile(workspaceId, p.work_id).data), from); if (!d.find("paper", id)) return; store(d, id, out); }
    catch (e) { if (!(e instanceof Oops)) console.error("reading", id, e); if (d.find("paper", id)) d.update("paper", id, { status: "failed", error: e instanceof Oops ? e.message : "We could not read this PDF. Try adding it again." }); } finally { running.delete(id); } })();
  running.set(id, work); return work;
}
/** After a restart nothing is running, so documents that were being read are started again. */
export function resume(d: Scoped, workspaceId: string) { for (const p of d.list<Paper>("paper", { where: { status: "reading" }, limit: 200 })) if (!running.has(p.id)) void queue(workspaceId, p.id); }
export const settled = async () => { while (running.size) await Promise.all(running.values()); };
export function store(d: Scoped, id: string, o: Awaited<ReturnType<typeof readPdf>>) {
  db().transaction(() => {
    db().prepare("delete from sheet where paper_id = ?").run(id); db().prepare("delete from change where paper_id = ?").run(id); for (const s of o.pages) d.insert("sheet", { paper_id: id, ...s, scan: Number(s.scan) });
    const p = d.get<Paper>("paper", id); d.update("paper", id, { status: "ready", error: null, title: p.title || o.title, lang: p.title ? p.lang : o.lang, pages: o.pages.length, source: o.source, source_why: o.why, has_tags: Number(o.hasTags), facts: o.facts, before: p.before === "[]" ? o.before : p.before, made: p.made ?? o.made, draft_id: null, draft_checks: [], draft_said: [] });
  })();
}

export type Listed = Omit<Paper, "facts" | "before" | "draft_checks" | "draft_said" | "approved_checks" | "reasons"> & { facts: Facts; count: number | null; paths: string[]; share: number; hint: Hint; changes: number };
export const reportOf = (d: Scoped) => d.list<ReportRow>("report", { desc: true, limit: 1 })[0];
/** Every document, the most opened first, with the share of all downloads that it and those before it cover. */
export function listPapers(d: Scoped): { papers: Listed[]; report: ReportRow | undefined; missing: Row[]; covered: number; total: number } {
  const all = d.list<Paper>("paper", { limit: 6000 }), report = reportOf(d), m = match(all, report ? list<Row[]>(report.rows) : []), body = place(d).body, by = new Map(m.docs.map((x) => [x.id, x])); let sum = 0;
  const papers = all.map((p): Listed => { const { before: _b, draft_checks: _c, draft_said: _s, approved_checks: _a, reasons: _r, ...rest } = p, x = by.get(p.id)!, facts = { fields: 0, links: 0, pictures: 0, scans: [], letters: 0, notes: [], ...list<Partial<Facts>>(p.facts) }; return { ...rest, facts, count: x.count, paths: x.paths, share: 0, changes: 0, hint: hint({ name: p.name, paths: x.paths, count: x.count, reported: !!report, fields: facts.fields, made: p.made }, body) }; })
    .sort((a, b) => (b.count ?? -1) - (a.count ?? -1) || a.name.localeCompare(b.name));
  // Two copies of one file share one count, so it is added once.
  const seen = new Set<string>(); for (const p of papers) { const k = p.paths.join("|"); if (p.count && !seen.has(k)) sum += p.count; seen.add(k); p.share = m.total ? sum / m.total : 0; }
  const done = new Set<string>(); let covered = 0; for (const p of papers) { const k = p.paths.join("|"); if (p.status === "approved" && p.count && !done.has(k)) { covered += p.count; done.add(k); } }
  return { papers, report, missing: m.missing, covered: m.total ? covered / m.total : 0, total: m.total };
}

export type Page = { page: number; width: number; height: number; scan: boolean; blocks: Block[]; seenBy: string | null };
const pageOf = (s: Sheet): Page => ({ page: s.page, width: s.width, height: s.height, scan: !!s.scan, blocks: list<Block[]>(s.blocks), seenBy: s.seen_by });
export const sheetsOf = (d: Scoped, id: string) => d.list<Sheet>("sheet", { where: { paper_id: id }, order: "page", limit: 500 });
export function openPaper(d: Scoped, id: string) {
  const p = d.get<Paper>("paper", id, it), l = listPapers(d).papers.find((x) => x.id === id)!;
  return { paper: { ...l, before: list<Result[]>(p.before), checks: list<Result[]>(p.status === "approved" ? p.approved_checks : p.draft_checks), said: list<Said[]>(p.draft_said), reasons: list<Record<string, string>>(p.reasons), changes: undoable(d, id) }, pages: sheetsOf(d, id).map(pageOf) };
}
const undoable = (d: Scoped, id: string) => (db().prepare("select count(*) n from change where paper_id = ? and workspace_id = ?").get(id, d.get<Paper>("paper", id, it).workspace_id) as { n: number }).n;
function open(d: Scoped, id: string): Paper { const p = d.get<Paper>("paper", id, it); if (p.status === "approved") throw new Oops(409, "This document is approved. Open it again before you change it."); if (p.status !== "ready") throw new Oops(409, p.status === "reading" ? "This document is still being read." : p.error ?? "This document could not be read."); return p; }
const stale = { draft_id: null, draft_checks: [], draft_said: [] };
/** Throws the old draft away, so nobody approves a file that doesn't match the page. */
function loosen(ws: Workspace, p: Paper) { if (p.draft_id && p.draft_id !== p.approved_id) try { deleteFile(ws.id, p.draft_id); } catch { /* Already gone. */ } ws.data.update("paper", p.id, stale); }

const n = z.number().int(), id = z.string().max(20);
export const EditIn = z.object({ page: n.min(0), edit: z.discriminatedUnion("do", [
  z.object({ do: z.literal("kind"), id, kind: z.enum(Object.keys(kinds) as [keyof typeof kinds]) }), z.object({ do: z.literal("alt"), id, alt: z.string().max(2000) }), z.object({ do: z.literal("move"), id, to: n.min(0) }),
  z.object({ do: z.literal("split"), id, after: n.min(1) }), z.object({ do: z.literal("join"), id }), z.object({ do: z.literal("heads"), id, rows: n.min(0).max(50), cols: n.min(0).max(20) }),
]) });
const sayEdit = (e: Edit, b: Block | undefined) => { const w = `"${(b?.text || b?.alt || (b ? kinds[b.kind] : "")).slice(0, 40)}"`; return e.do === "kind" ? `${w} is now ${kinds[e.kind].toLowerCase()}` : e.do === "alt" ? `Words for ${b?.kind === "Field" ? "a field" : b?.kind === "Table" ? "a table" : "a picture"}: "${e.alt.slice(0, 60)}"` : e.do === "move" ? `${w} moved to place ${e.to + 1}` : e.do === "split" ? `${w} split` : e.do === "join" ? `${w} joined with the next part` : `${w} has ${e.rows} heading ${e.rows === 1 ? "row" : "rows"} and ${e.cols} heading ${e.cols === 1 ? "column" : "columns"}`; };
export function editPage(ws: Workspace, paperId: string, g: z.infer<typeof EditIn>): Page {
  const d = ws.data, p = open(d, paperId), s = d.list<Sheet>("sheet", { where: { paper_id: paperId, page: g.page } })[0]; if (!s) throw new Oops(404, "That page was not found.");
  const old = list<Block[]>(s.blocks), b = old.find((x) => x.id === g.edit.id); let next: Block[]; try { next = change(old, unpack(s.drawn), g.edit); } catch (e) { if (e instanceof CantEdit) throw new Oops(400, e.message); throw e; }
  const what = sayEdit(g.edit, b); d.insert("change", { paper_id: paperId, page: g.page, what, by_name: ws.userName, before: s.blocks }); loosen(ws, p); ws.record("page.changed", p.name, null, `Page ${g.page + 1}: ${what}`); return pageOf(d.update<Sheet>("sheet", s.id, { blocks: next }));
}
export function undo(ws: Workspace, paperId: string): { page: Page; what: string; left: number } {
  const d = ws.data, p = open(d, paperId), c = db().prepare("select * from change where paper_id = ? and workspace_id = ? order by created_at desc, rowid desc limit 1").get(paperId, ws.id) as { id: string; page: number; what: string; before: string } | undefined; if (!c) throw new Oops(409, "There is nothing to undo.");
  const s = d.list<Sheet>("sheet", { where: { paper_id: paperId, page: c.page } })[0]!; d.remove("change", c.id); loosen(ws, p); ws.record("page.undone", p.name, `Page ${c.page + 1}: ${c.what}`); return { page: pageOf(d.update<Sheet>("sheet", s.id, { blocks: c.before })), what: c.what, left: undoable(d, paperId) };
}
export function linesOfBlock(d: Scoped, paperId: string, page: number, blockId: string): string[] { const s = d.list<Sheet>("sheet", { where: { paper_id: paperId, page } })[0], b = s && list<Block[]>(s.blocks).find((x) => x.id === blockId); if (!b) throw new Oops(404, "That part was not found."); return linesIn(b, unpack(s.drawn)).map((l) => l.text); }

export const PaperIn = z.object({ title: z.string().trim().min(1, "Give the document a title.").max(200), lang: z.enum(Object.keys(langs) as [keyof typeof langs]).or(z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)), seen: n.min(0) }).partial();
export function setPaper(ws: Workspace, paperId: string, g: z.infer<typeof PaperIn>) {
  const d = ws.data, p = open(d, paperId);
  if (g.seen !== undefined) { const s = d.list<Sheet>("sheet", { where: { paper_id: paperId, page: g.seen } })[0]; if (s) d.update("sheet", s.id, { seen_by: ws.userName }); }
  const next = { ...(g.title !== undefined && g.title !== p.title ? { title: g.title } : {}), ...(g.lang !== undefined && g.lang !== p.lang ? { lang: g.lang } : {}) }; if (!Object.keys(next).length) return; loosen(ws, p); d.update("paper", p.id, next); ws.record("document.changed", p.name, { title: p.title, lang: p.lang }, next);
}
export const PileIn = z.discriminatedUnion("pile", [z.object({ pile: z.literal("fix") }), z.object({ pile: z.literal("down"), note: z.string().trim().max(500).default("") }), z.object({ pile: z.literal("exception"), exception: z.enum(Object.keys(exceptions) as [Exception]), yes: z.array(z.boolean()), note: z.string().trim().min(3, "Say in a few words why it fits.").max(500) })]);
export function setPile(ws: Workspace, paperId: string, g: z.infer<typeof PileIn>) {
  const d = ws.data, p = d.get<Paper>("paper", paperId, it);
  if (g.pile === "exception" && !(g.yes.length === exceptions[g.exception].ask.length && g.yes.every(Boolean))) throw new Oops(400, "Every part of the exception has to be true. If one is not, the document has to be fixed.");
  d.update("paper", p.id, { pile: g.pile, pile_by: ws.userName, pile_at: new Date().toISOString(), exception: g.pile === "exception" ? g.exception : null, exception_note: g.pile === "fix" ? "" : g.note }); ws.record("document.sorted", p.name, p.pile, g.pile === "exception" ? `${exceptions[g.exception].name}: ${g.note}` : g.pile === "fix" ? "Fix it" : `Take it down${g.note ? `: ${g.note}` : ""}`);
}
export async function readAgain(ws: Workspace, paperId: string, from: "tags" | "fresh") { const p = open(ws.data, paperId); if (from === "tags" && !p.has_tags) throw new Oops(409, "The file had no tags of its own."); loosen(ws, p); ws.data.update("paper", p.id, { status: "reading" }); ws.record("document.read", p.name, null, from === "tags" ? "From the file's own tags" : "From the page"); await queue(ws.id, p.id, from); }

export const WordsIn = z.object({ pages: z.array(z.object({ page: n.min(0), words: z.array(z.object({ text: z.string().max(200), x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number(), line: n, sure: z.number() })).max(5000) })).min(1).max(20) });
export async function giveWords(ws: Workspace, paperId: string, g: z.infer<typeof WordsIn>): Promise<Page[]> {
  const d = ws.data, p = open(d, paperId), sheets = sheetsOf(d, p.id); for (const x of g.pages) if (!sheets[x.page]?.scan) throw new Oops(409, `Page ${x.page + 1} already has words.`);
  const out = await addWords(new Uint8Array(readFile(ws.id, p.work_id).data), g.pages), f = await saveFile(ws.id, ws.userId, { name: p.name, bytes: out.pdf }, ["application/pdf"]); loosen(ws, p); if (p.work_id !== p.original_id) deleteFile(ws.id, p.work_id);
  const words = g.pages.flatMap((x) => x.words), low = words.filter((w) => w.sure < 70).length; d.update("paper", p.id, { work_id: f.id, facts: { ...list<Facts>(p.facts), ...out.facts } });
  const head = out.pages.flatMap((x) => x.blocks).find((b) => b.kind === "H1"); if (!p.title && head) d.update("paper", p.id, { title: head.text.slice(0, 200) });
  for (const s of out.pages as SheetOut[]) d.update("sheet", sheets[s.page].id, { blocks: s.blocks, drawn: s.drawn, scan: 0 }); ws.record("scan.read", p.name, null, `${words.length} words on ${g.pages.length} ${g.pages.length === 1 ? "page" : "pages"}, ${low} unsure`);
  return sheetsOf(d, p.id).filter((s) => g.pages.some((x) => x.page === s.page)).map(pageOf);
}

/** Makes the fixed file from the tags as they are now, and checks the file itself. */
export async function build(ws: Workspace, paperId: string): Promise<{ checks: Result[]; said: Said[] }> {
  const d = ws.data, p = open(d, paperId); if (p.draft_id) return { checks: list(p.draft_checks), said: list(p.draft_said) };
  const stamp = p.updated_at, pages = sheetsOf(d, p.id), out = await buildPdf(new Uint8Array(readFile(ws.id, p.work_id).data), { title: p.title || p.name, lang: p.lang, pages: pages.map((s) => ({ width: s.width, height: s.height, scan: !!s.scan, blocks: list<Block[]>(s.blocks) })) });
  if (out.lost.length) throw new Oops(500, `The words on page ${out.lost[0] + 1} would change, so we did not make the file. Tell us through the contact page.`);
  const now = open(d, paperId); if (now.draft_id) return { checks: list(now.draft_checks), said: list(now.draft_said) }; if (now.updated_at !== stamp) throw new Oops(409, "The document was changed while the file was being made. Try again.");
  const f = await saveFile(ws.id, ws.userId, { name: p.name, bytes: out.pdf }, ["application/pdf"]); d.update("paper", p.id, { draft_id: f.id, draft_checks: out.checks, draft_said: out.said }); return { checks: out.checks, said: out.said };
}
/** What stops the document from being approved. A failed check can be passed over with a written reason, but a missing picture description or label can't. */
export function blockers(checks: Result[], reasons: Record<string, string>): { id: RuleId; name: string; found: string; pages: number[]; canExplain: boolean }[] {
  return checks.filter((c) => c.state === "fail").map((c) => { const r = rules.find((x) => x.id === c.id)!; return { id: r.id, name: r.name, found: c.found, pages: c.pages, canExplain: !["pictures", "fields"].includes(r.id) }; }).filter((b) => !(b.canExplain && (reasons[b.id] ?? "").trim().length >= 5));
}
export const ApproveIn = z.object({ order: z.literal(true, { error: "Read the document through once, then tick the box." }), pictures: z.boolean(), reasons: z.record(z.string(), z.string().max(500)).default({}) });
export async function approve(ws: Workspace, paperId: string, g: z.infer<typeof ApproveIn>) {
  const d = ws.data, { checks } = await build(ws, paperId), p = open(d, paperId), left = blockers(checks, g.reasons); if (left.length) throw new Oops(409, `Not ready yet. ${left.map((b) => `${b.name}: ${b.found}`).join(". ")}.`, "not_ready");
  if (checks.some((c) => c.id === "pictures" && c.state === "person") && !g.pictures) throw new Oops(400, "Look at each picture's description, then tick the box.");
  const kept = Object.fromEntries(Object.entries(g.reasons).filter(([k, v]) => v.trim() && checks.some((c) => c.id === k && c.state === "fail"))), at = new Date().toISOString();
  d.update("paper", p.id, { status: "approved", pile: "fix", pile_by: p.pile_by ?? ws.userName, pile_at: p.pile_at ?? at, exception: null, approved_id: p.draft_id, approved_by: ws.userName, approved_at: at, approved_checks: checks, reasons: kept }); ws.record("document.approved", p.name, null, `${checks.filter((c) => c.state === "pass").length} checks passed${Object.keys(kept).length ? `, ${Object.keys(kept).length} explained` : ""}`);
}
export function reopen(ws: Workspace, paperId: string) { const p = ws.data.get<Paper>("paper", paperId, it); if (p.status !== "approved") throw new Oops(409, "This document is not approved."); db().transaction(() => { keepVersion(ws.data, p); ws.data.update("paper", p.id, { status: "ready", approved_id: null, ...stale }); ws.record("document.reopened", p.name); })(); }
export function removePaper(ws: Workspace, paperId: string) { const p = ws.data.get<Paper>("paper", paperId, it); assertCanDelete(ws, p, "This document was approved, so its files are kept as proof."); for (const f of new Set([p.original_id, p.work_id, p.draft_id, p.approved_id, ...versionsOf(ws.data, p.id).map((v) => v.file_id)])) if (f) try { deleteFile(ws.id, f); } catch { /* Already gone. */ } db().prepare("delete from share where kind = 'paper' and record_id = ? and workspace_id = ?").run(p.id, ws.id); ws.data.remove("paper", p.id); ws.record("document.deleted", p.name); }
/** The file a person gets: the approved one, else the draft that was checked. Asking for it never changes anything. */
export function fixedPdf(workspaceId: string, p: Paper) { const id = p.status === "approved" ? p.approved_id : p.draft_id; if (!id) throw new Oops(409, "Run the checks first. That makes the file."); const base = p.name.replace(/\.pdf$/i, ""); return { bytes: new Uint8Array(readFile(workspaceId, id).data), name: p.status === "approved" ? `${base}.pdf` : `${base} draft.pdf` }; }
export const originalPdf = (workspaceId: string, p: Paper) => new Uint8Array(readFile(workspaceId, p.original_id).data);

export const RemarkIn = z.object({ remark: z.string().trim().min(2, "Write a few words.").max(2000), name: z.string().trim().max(100).default(""), website: z.string().max(200).optional() });

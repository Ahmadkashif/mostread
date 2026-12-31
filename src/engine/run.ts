/** Works on one PDF in a process of its own, so a huge or broken file can't stop the website. Use: node src/engine/run.ts <folder with job.json and in.pdf> */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import type { PDFDocument } from "@cantoo/pdf-lib";
import { check, type Result } from "./check.ts";
import { dictOf, get, N, textOf } from "./font.ts";
import { keep, worth } from "./kept.ts";
import { type Block, type Layout, isAddress, layOut } from "./layout.ts";
import { CantRead, openPdf, savePdf } from "./open.ts";
import { type PageRead, type Piece, readPage, type Spot } from "./page.ts";
import { openTags, readAloud, type Said } from "./read.ts";
import { addWords, type Word } from "./scan.ts";
import { writeTags } from "./tag.ts";
import { readTree } from "./tree.ts";

export type SheetOut = { page: number; width: number; height: number; scan: boolean; blocks: Block[]; drawn: string };
export type Facts = { fields: number; links: number; pictures: number; scans: number[]; letters: number; notes: string[] };
export type ReadOut = { title: string; lang: string; made: string | null; source: "read" | "tags"; why: string; hasTags: boolean; facts: Facts; before: Result[]; pages: SheetOut[] };
export type BuildOut = { checks: Result[]; said: Said[]; lost: number[] };
export type Job =
  | { do: "read"; from: "auto" | "tags" | "fresh" }
  | { do: "words"; pages: { page: number; words: Word[] }[] }
  | { do: "build"; title: string; lang: string; pages: { width: number; height: number; scan: boolean; blocks: Block[] }[] };

/** What an edit needs to know about a page, small enough to keep. */
export const pack = (p: PageRead): string => deflateSync(JSON.stringify({ i: p.index, w: p.width, h: p.height, p: p.pieces.map((x) => [x.id, x.kind === "text" ? x.text : x.kind[0], [x.x0, x.y0, x.x1, x.y1, x.size, x.base].map((v) => Math.round(v * 10) / 10), +x.bold, x.kind === "text" ? 1 : 0, +x.level, x.colour]), s: p.spots.map((s) => [s.id, s.kind, s.type, [s.x0, s.y0, s.x1, s.y1], s.tip]) })).toString("base64");
export function unpack(s: string): PageRead {
  const d = JSON.parse(inflateSync(Buffer.from(s, "base64"), { maxOutputLength: 2e8 }).toString()) as { i: number; w: number; h: number; p: [number, string, number[], number, number, number, string][]; s: [number, Spot["kind"], Spot["type"], number[], string][] };
  return { index: d.i, width: d.w, height: d.h, units: [], fonts: new Map(), trouble: [],
    pieces: d.p.map(([id, t, b, bold, isText, level, colour]) => ({ id, kind: isText ? "text" : ({ i: "image", p: "path", s: "shade" } as const)[t] ?? "path", text: isText ? t : "", x0: b[0], y0: b[1], x1: b[2], y1: b[3], size: b[4], base: b[5], bold: !!bold, level: !!level, colour, italic: false, font: "", hidden: false, unread: 0, rules: [], curves: 0, filled: false, was: null, artifact: false, unit: 0, from: 0, to: 0 }) as Piece),
    spots: d.s.map(([id, kind, type, b, tip]) => ({ id, kind, type, x0: b[0], y0: b[1], x1: b[2], y1: b[3], tip, url: "", field: "", shown: true, dict: undefined as never })) };
}
const LANGS: Record<string, string[]> = { "en-US": ["the", "and", "of", "to", "for", "is"], "es-US": ["el", "los", "de", "que", "para", "una"], fr: ["le", "les", "des", "est", "pour", "une"], pt: ["os", "uma", "não", "para", "com", "são"], de: ["der", "und", "die", "das", "für", "ist"], vi: ["của", "và", "các", "được", "không", "cho"], ht: ["nan", "yo", "pou", "ak", "ou", "gen"], tl: ["ang", "ng", "sa", "mga", "ay", "para"] };
/** The language with the most of its small words in the text. English when unsure. */
export function guessLang(text: string): string { const w = text.toLowerCase().split(/[^\p{L}]+/u), n = new Map<string, number>(); for (const x of w) n.set(x, (n.get(x) ?? 0) + 1); const s = Object.entries(LANGS).map(([k, l]) => [k, l.reduce((a, x) => a + (n.get(x) ?? 0), 0)] as const).sort((a, b) => b[1] - a[1]); return s[0][1] > 5 && s[0][1] > 1.3 * s[1][1] ? s[0][0] : "en-US"; }

const readAll = (doc: PDFDocument) => doc.getPages().map((_, i) => readPage(doc, i));
const sheets = (l: Layout, pages: PageRead[]): SheetOut[] => l.pages.map((p, page) => ({ page, width: p.width, height: p.height, scan: p.scan, blocks: p.blocks, drawn: pack(pages[page]) }));
function facts(doc: PDFDocument, l: Layout, pages: PageRead[]): Facts {
  const c = doc.context, form = dictOf(c, doc.catalog.get(N("AcroForm"))), all = l.pages.flatMap((p) => p.blocks), notes: string[] = [], loose = new Set(pages.flatMap((p) => [...p.fonts.values()].filter((f) => !f.embedded).map((f) => f.name)));
  if (pages.some((p) => p.spots.some((s) => s.type === "sign" && get(c, s.dict, "V")))) notes.push("This file is signed. Any change breaks a digital signature. Fix the file first and have it signed again.");
  if (form?.get(N("XFA"))) notes.push("This form was made in Adobe LiveCycle. Its scripts may stop working. Try the form after the fix.");
  if (loose.size) notes.push(`${loose.size === 1 ? "One font is" : `${loose.size} fonts are`} not inside the file (${[...loose].slice(0, 3).join(", ")}). The page looks the same as before, but strict PDF checkers will mention it.`);
  const lost = pages.reduce((n, p) => n + p.pieces.reduce((k, x) => k + x.unread, 0), 0); if (lost) notes.push(`${lost} letters have no meaning inside the file, so a screen reader can't say them. Make the PDF again from the program it came from.`);
  for (const t of new Set(pages.flatMap((p) => p.trouble))) notes.push(t);
  return { fields: pages.reduce((n, p) => n + p.spots.filter((s) => s.kind === "field" && s.shown).length, 0), links: pages.reduce((n, p) => n + p.spots.filter((s) => s.kind === "link").length, 0), pictures: all.filter((b) => b.kind === "Figure").length, scans: l.pages.flatMap((p, i) => (p.scan ? [i] : [])), letters: pages.reduce((n, p) => n + p.pieces.reduce((k, x) => k + x.text.length, 0), 0), notes };
}
export async function readJob(bytes: Uint8Array, from: "auto" | "tags" | "fresh"): Promise<ReadOut> {
  const doc = await openPdf(bytes), o = openTags(doc), pages = o.pages, ours = layOut(pages), w = worth(o.tree, pages), text = pages.map((p) => p.pieces.map((x) => x.text).join(" ")).join(" ");
  if (dictOf(doc.context, doc.catalog.get(N("AcroForm")))?.get(N("XFA")) && pages.length === 1 && /please wait/i.test(text)) throw new CantRead("This form only opens in Adobe Reader. The page inside it says Please wait and nothing else. Open it in Adobe, print it to a new PDF, and add that.");
  const tags = from === "tags" ? !!o.tree && w.covered > 0 : from === "auto" && w.good, l = tags ? keep(o.tree!, pages, ours) : ours, given = doc.getTitle()?.trim() ?? "", set = textOf(get(doc.context, doc.catalog, "Lang")).trim();
  // A title that is a file name or a program's name says nothing. The main heading says more.
  const good = given.length > 3 && !isAddress(given) && !/\.(pdf|docx?|indd|xlsx?|pptx?|pmd|qxd)$/i.test(given) && !/^(microsoft|untitled|document\d*|slide|layout)\b/i.test(given) && !/^[\w-]*\d[\w-]*$/.test(given);
  let made: string | null = null; try { made = doc.getCreationDate()?.toISOString().slice(0, 10) ?? null; } catch { /* Not a date. */ }
  return { title: (good ? given : l.title).slice(0, 200), lang: /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(set) ? set : guessLang(text), made, source: tags ? "tags" : "read", why: tags || from !== "fresh" ? w.why : "Read again from the page.", hasTags: !!o.tree && w.covered > 0, facts: facts(doc, l, pages), before: check(o), pages: sheets(l, pages) };
}
export async function wordsJob(bytes: Uint8Array, given: { page: number; words: Word[] }[]): Promise<{ pdf: Uint8Array; pages: SheetOut[]; facts: Facts }> {
  const doc = await openPdf(bytes); for (const g of given) await addWords(doc, g.page, g.words); const pdf = await savePdf(doc), again = await openPdf(pdf), pages = readAll(again), l = layOut(pages), want = new Set(given.map((g) => g.page));
  return { pdf, pages: sheets(l, pages).filter((p) => want.has(p.page)), facts: facts(again, l, pages) };
}
const letters = (p: PageRead) => p.pieces.map((x) => x.text).join("").replace(/\s/g, "");
export async function buildJob(bytes: Uint8Array, job: Extract<Job, { do: "build" }>): Promise<BuildOut & { pdf: Uint8Array }> {
  const doc = await openPdf(bytes), pages = readAll(doc), was = pages.map(letters);
  writeTags(doc, pages, { title: job.title, body: 0, pages: job.pages.map((p) => ({ ...p, trouble: [] })) }, { title: job.title, lang: job.lang }); const pdf = await savePdf(doc);
  // Everything below is read from the finished bytes.
  const o = openTags(await openPdf(pdf)); return { pdf, checks: check(o), said: readAloud(o), lost: o.pages.flatMap((p, i) => (letters(p) === was[i] ? [] : [i])) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2], job = JSON.parse(readFileSync(join(dir, "job.json"), "utf8")) as Job, bytes = new Uint8Array(readFileSync(join(dir, "in.pdf"))), put = (o: object) => writeFileSync(join(dir, "out.json"), JSON.stringify(o));
  try {
    if (job.do === "read") put(await readJob(bytes, job.from));
    else { const { pdf, ...rest } = job.do === "words" ? await wordsJob(bytes, job.pages) : await buildJob(bytes, job); writeFileSync(join(dir, "out.pdf"), pdf); put(rest); }
  } catch (e) { if (!(e instanceof CantRead)) console.error(e); put({ cant: e instanceof CantRead ? e.message : "We could not read this PDF. Open it in the program that made it, save it again and add the new copy." }); }
}

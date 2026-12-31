import { strToU8, zipSync } from "fflate";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { rules } from "../engine/check.ts";
import { exceptions, rule } from "../engine/rule.ts";
import { readFile } from "../server/files.ts";
import type { Workspace } from "../server/workspace.ts";
import type { Paper } from "./papers.ts";
import { type Entry, type Log, logOf, pileWords, stateOf } from "./state.ts";

const day = (d: string | null) => (d ? d.slice(0, 10) : ""), pct = (n: number) => `${Math.round(n * 100)}%`;
const decided = (p: Entry) => (p.pile === "exception" && p.exception ? `${exceptions[p.exception].name}, 28 CFR ${exceptions[p.exception].section}` : p.pile ? pileWords[p.pile] : "Not decided");
const nameOf = (id: string) => rules.find((r) => r.id === id)?.name ?? id;
export const stateWords = { pass: "Passed", fail: "Did not pass", person: "Checked by a person", none: "Not needed" } as const;

type Cell = string | number | null; type Tab = { name: string; widths: number[]; rows: Cell[][]; pct?: number[] };
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function xml({ widths, rows, pct: p = [] }: Tab) {
  const cell = (c: Cell, r: number, i: number) => { const ref = `${String.fromCharCode(65 + i)}${r + 1}`, s = r === 0 ? 1 : p.includes(i) ? 2 : 3; return c === null || c === "" ? `<c r="${ref}" s="${s}"/>` : typeof c === "number" ? `<c r="${ref}" s="${s}"><v>${c}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`; };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, i) => cell(c, y, i)).join("")}</row>`).join("")}</sheetData></worksheet>`;
}
/** The log as an Excel file: every document, every check, and what the report had that we don't. */
export function logSheet(l: Log): Uint8Array<ArrayBuffer> {
  const tabs: Tab[] = [
    { name: "Documents", widths: [38, 34, 8, 11, 13, 15, 34, 20, 13, 44, 18, 20, 13, 40], pct: [4], rows: [["File", "Title", "Pages", "Downloads", "Running share", "State", "Decision", "Decided by", "On", "Reason", "Structure from", "Approved by", "On", "Remark from a reader"], ...l.entries.map((p): Cell[] => [p.name, p.title, p.pages, p.count, l.total ? p.share : null, stateOf(p), decided(p), p.pile_by, day(p.pile_at), p.exception_note, p.source === "tags" ? "The file's own tags" : "Read from the page", p.approved_by, day(p.approved_at), p.remark ? `${p.remark_by}: ${p.remark}` : ""])] },
    { name: "Checks", widths: [38, 46, 10, 22, 50, 50], rows: [["File", "Check", "WCAG", "Result", "Found", "Reason given"], ...l.entries.flatMap((p) => p.checks.map((c): Cell[] => [p.name, nameOf(c.id), rules.find((r) => r.id === c.id)?.wcag ?? "", stateWords[c.state], c.found, p.reasons[c.id] ?? ""]))] },
    { name: "In the report only", widths: [60, 12], rows: [["Address in the download report", "Downloads"], ...l.missing.map((m): Cell[] => [m.path, m.count])] },
  ], ns = "http://schemas.openxmlformats.org/", type = "application/vnd.openxmlformats-officedocument.spreadsheetml", head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${head}<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${tabs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`${head}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${head}<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${tabs.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${head}<Relationships xmlns="${ns}package/2006/relationships">${tabs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId9" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`${head}<styleSheet xmlns="${ns}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="9" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs></styleSheet>`),
  };
  tabs.forEach((t, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(xml(t)); }); return zipSync(files, { level: 6 });
}

const font = (w: number) => readFileSync(join(/* turbopackIgnore: true */ process.cwd(), "node_modules/@fontsource/overpass/files", `overpass-latin-${w}-normal.woff`));
const clean = (s: string) => s.normalize("NFC").replace(/[\s\u2028\u2029]+/g, " ").replace(/[^\u0020-\u007e\u00a0-\u00ff\u0131\u0152\u0153\u02c6\u02da\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u20ac\u2122]/gu, "?"), INK = "#17224d", SOFT = "#475170";
const sayDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
/** The log as a tagged PDF, for the board or a complaint file. */
export async function logPdf(l: Log): Promise<Uint8Array<ArrayBuffer>> {
  const d = new PDFDocument({ size: "LETTER", margins: { top: 60, bottom: 60, left: 60, right: 60 }, pdfVersion: "1.7", tagged: true, lang: "en-US", displayTitle: true, bufferPages: true, info: { Title: `PDF access log, ${clean(l.body)}`, Author: clean(l.body), Creator: "Mostread" } }), parts: Buffer[] = [], end = new Promise<void>((r) => d.on("end", r)); d.on("data", (b: Buffer) => parts.push(b));
  d.registerFont("r", font(400)); d.registerFont("b", font(700)); const root = d.struct("Document"); d.addStructure(root); const W = 492, room = (h: number) => { if (d.y + h > 720) d.addPage(); };
  const head = (n: 1 | 2 | 3, t: string) => { room(n === 1 ? 60 : 90); d.y += n === 1 ? 0 : n === 2 ? 16 : 10; root.add(d.struct(`H${n}`, {}, () => { d.font("b").fontSize([22, 15, 11.5][n - 1]).fillColor(INK).text(clean(t), 60, d.y, { width: W }); })); d.y += n === 3 ? 2 : 6; };
  const para = (t: string, o: { size?: number; color?: string; gap?: number } = {}) => { if (!t) return; d.font("r").fontSize(o.size ?? 10); room(Math.min(90, d.heightOfString(clean(t), { width: W, lineGap: 2 }))); root.add(d.struct("P", {}, () => { d.font("r").fontSize(o.size ?? 10).fillColor(o.color ?? INK).text(clean(t), 60, d.y, { width: W, lineGap: 2 }); })); d.y += o.gap ?? 5; };
  const table = (cols: string[], widths: number[], rows: string[][], right: number[] = []) => {
    const t = d.struct("Table"); root.add(t);
    const put = (cells: string[], top: boolean, first = true) => {
      d.font(top ? "b" : "r").fontSize(9); const h = Math.max(...cells.map((c, i) => d.heightOfString(clean(c) || " ", { width: widths[i] - 8, lineGap: 1.5 }))) + 7; if (d.y + h > 720) { d.addPage(); if (!top) put(cols, true, false); } const y = d.y, tr = d.struct("TR"); if (first) t.add(tr); let x = 60;
      const run = () => cells.forEach((c, i) => { const at = x; x += widths[i]; const draw = () => { d.font(top ? "b" : "r").fontSize(9).fillColor(INK).text(clean(c) || " ", at + 4, y + 4, { width: widths[i] - 8, lineGap: 1.5, align: right.includes(i) ? "right" : "left" }); }; if (first) tr.add(d.struct(top ? "TH" : "TD", top ? { scope: "Column" } as never : {}, draw)); else { d.markContent("Artifact", { type: "Layout" }); draw(); d.endMarkedContent(); } });
      run(); tr.end(); d.markContent("Artifact", { type: "Layout" }); d.moveTo(60, y + h).lineTo(60 + W, y + h).lineWidth(top ? 1.2 : 0.5).strokeColor(top ? INK : "#aab3c9").stroke(); d.endMarkedContent(); d.y = y + h;
    };
    put(cols, true); rows.forEach((r) => put(r, false)); t.end(); d.y += 8;
  };
  const done = l.entries.filter((p) => p.status === "approved"), rest = l.entries.filter((p) => p.status !== "approved");
  head(1, "PDF access log"); para(`${l.body}. Made on ${sayDay(l.made)}.${l.contact ? ` Contact: ${l.contact}.` : ""}`);
  para(`${done.length} of ${l.entries.length} documents are fixed and approved.${l.report ? ` They cover ${pct(l.covered)} of the ${l.total.toLocaleString("en-US")} downloads in "${l.report.name}", added on ${sayDay(l.report.on)}.` : " No download report was added, so use is not known."}`);
  para(`This log says which checks a machine ran on each finished file and what a named person confirmed. It is not a certificate that a document meets ${rule.standard}.`, { color: SOFT });
  head(2, "Every document, the most opened first"); table(["File", "Downloads", "State", "Decision", "By"], [186, 58, 74, 104, 70], l.entries.map((p) => [p.name, p.count == null ? "Not in report" : p.count.toLocaleString("en-US"), stateOf(p), decided(p), p.approved_by ?? p.pile_by ?? ""]), [1]);
  if (done.length) head(2, "Approved documents");
  for (const p of done) {
    head(3, `${p.title} (${p.name})`); para(`Approved by ${p.approved_by} on ${sayDay(p.approved_at!)}. ${p.pages} ${p.pages === 1 ? "page" : "pages"}. The structure came from ${p.source === "tags" ? "the file's own tags" : "reading the page"}.`);
    const pass = p.checks.filter((c) => c.state === "pass"); para(`Passed by machine: ${pass.map((c) => nameOf(c.id).toLowerCase()).join("; ")}.`); para(`Confirmed by ${p.approved_by}: ${p.checks.filter((c) => c.state === "person").map((c) => nameOf(c.id).toLowerCase()).join("; ") || "nothing needed"}.`);
    for (const c of p.checks.filter((x) => x.state === "fail")) para(`Did not pass: ${nameOf(c.id).toLowerCase()} (${c.found}). Reason given: ${p.reasons[c.id] ?? "none"}`); if (p.remark) para(`A reader wrote on ${sayDay(p.remark_at!)}: "${p.remark}" (${p.remark_by || "no name"})`);
  }
  const chosen = rest.filter((p) => p.pile === "exception" || p.pile === "down"); if (chosen.length) head(2, "Documents we decided not to fix");
  for (const p of chosen) { head(3, p.name); para(`${decided(p)}. Decided by ${p.pile_by} on ${sayDay(p.pile_at!)}.${p.exception_note ? ` ${p.exception_note}` : ""}`); if (p.exception) para(`The rule's words: "${exceptions[p.exception].words}"`, { color: SOFT, size: 9 }); }
  if (l.missing.length) { head(2, "In the download report, but not added here"); table(["Address", "Downloads"], [412, 80], l.missing.slice(0, 300).map((m) => [m.path, m.count.toLocaleString("en-US")]), [1]); if (l.missing.length > 300) para(`And ${l.missing.length - 300} more. The Excel log has them all.`); }
  head(2, "Where the rule comes from"); para(`${rule.sources.text.name}: ${rule.sources.text.url}`); para(`${rule.sources.sheet.name}: ${rule.sources.sheet.url}`); para(`Read on ${sayDay(rule.read)}. ${rule.changed}`);
  root.end(); const n = d.bufferedPageRange().count; for (let i = 0; i < n; i++) { d.switchToPage(i); const m = d.page.margins.bottom; d.page.margins.bottom = 0; d.markContent("Artifact", { type: "Pagination" }); d.font("r").fontSize(8).fillColor(SOFT).text(`${clean(l.body)}, PDF access log, page ${i + 1} of ${n}`, 60, 748, { width: W, lineBreak: false }); d.endMarkedContent(); d.page.margins.bottom = m; }
  d.end(); await end; return new Uint8Array(Buffer.concat(parts));
}
/** Every approved file, and the log, in one ZIP. */
export async function fixedZip(ws: Workspace): Promise<Uint8Array<ArrayBuffer>> {
  const l = logOf(ws), out: Record<string, Uint8Array> = { "PDF access log.pdf": await logPdf(l), "PDF access log.xlsx": logSheet(l) }, used = new Set<string>();
  for (const p of ws.data.list<Paper>("paper", { where: { status: "approved" }, limit: 6000 })) { let name = p.name, i = 2; while (used.has(name.toLowerCase())) name = p.name.replace(/(\.pdf)?$/i, ` ${i++}.pdf`); used.add(name.toLowerCase()); out[`fixed/${name}`] = new Uint8Array(readFile(ws.id, p.approved_id!).data); }
  return zipSync(out, { level: 1 });
}

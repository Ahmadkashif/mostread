import { strFromU8, unzipSync } from "fflate";

export type Row = { path: string; count: number };
export type Report = { rows: Row[]; kind: "log" | "table"; from: string; skipped: number; note: string };
export class CantCount extends Error {}

/** A sheet with commas, semicolons or tabs. Quoted cells may hold any of them, and new lines. */
export function cells(text: string): string[][] {
  const head = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).slice(0, 5).join("\n"), sep = [",", ";", "\t"].map((s) => ({ s, n: head.split(s).length })).sort((a, b) => b.n - a.n)[0].s;
  const rows: string[][] = [[]]; let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; } else if (c === sep) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); } else cell += c; }
  rows.at(-1)!.push(cell); return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}
const plain = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&amp;/g, "&");
/** The first sheet of an Excel file that holds anything. */
export function sheet(bytes: Uint8Array): string[][] {
  let z: Record<string, Uint8Array>;
  try { let size = 0; z = unzipSync(bytes, { filter: (f) => { const want = /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name); if (want && (size += f.originalSize) > 60e6) throw new Error("big"); return want; } }); } catch { throw new CantCount("This Excel file can't be read. Save it as CSV and try again."); }
  const words = [...strFromU8(z["xl/sharedStrings.xml"] ?? new Uint8Array()).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => plain([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
  for (const name of Object.keys(z).filter((n) => n.includes("sheet")).sort((a, b) => a.length - b.length || a.localeCompare(b))) {
    const rows = [...strFromU8(z[name]).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => { const out: string[] = []; for (const m of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const col = [.../r="([A-Z]+)/.exec(m[1])?.[1] ?? ""].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, v = /<v>([\s\S]*?)<\/v>/.exec(m[2] ?? "")?.[1] ?? "", s = /t="s"/.test(m[1]) ? words[+v] ?? "" : /t="inlineStr"/.test(m[1]) ? plain([...(m[2] ?? "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")) : plain(v); out[col < 0 ? out.length : col] = s.trim(); } return Array.from(out, (x) => x ?? ""); }).filter((r) => r.some((c) => c));
    if (rows.length) return rows;
  }
  throw new CantCount("This Excel file has no rows.");
}
const isPdf = (s: string) => /\.pdf(?:$|[?#\s"])/i.test(s), number = (s: string) => { const t = s.replace(/[\s,\u00a0]/g, ""); return /^\d+(\.\d+)?$/.test(t) ? Math.round(+t) : null; };
const LOG = /^(\S+) \S+ \S+ \[([^\]]+)\] "(?:GET) (\S+)[^"]*" (\d{3}) \S+(?: "[^"]*" "([^"]*)")?/, ROBOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|http-?client|scan/i;
const when = (s: string) => { const m = /^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2})/.exec(s); return m ? Date.UTC(+m[3], "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[2]) / 3, +m[1], +m[4], +m[5]) / 6e4 : 0; };

/** Reads a download report: a spreadsheet or CSV from any analytics tool, or the web server's own log. */
export function readReport(bytes: Uint8Array): Report {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return fromTable(sheet(bytes));
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe, text = new TextDecoder(wide ? "utf-16le" : "utf-8").decode(bytes).replace(/^\ufeff/, "");
  const lines = text.split("\n", 20).filter((l) => l.trim()); if (lines.some((l) => /^\S+ \S+ \S+ \[[^\]]+\] "[A-Z]+ \S+/.test(l))) return fromLog(text);
  return fromTable(cells(text.split("\n").filter((l) => !l.startsWith("#")).join("\n")));
}
function fromLog(text: string): Report {
  const n = new Map<string, number>(), seen = new Map<string, number>(); let skipped = 0;
  for (const l of text.split("\n")) {
    const m = LOG.exec(l); if (!m || !isPdf(m[3])) continue; if (!["200", "206"].includes(m[4]) || ROBOT.test(m[5] ?? "")) { skipped++; continue; }
    // A reader often fetches one file in many parts. Parts within ten minutes are one download.
    const path = m[3].replace(/[?#].*$/, ""), key = `${m[1]} ${path}`, t = when(m[2]), last = seen.get(key); seen.set(key, t); if (last !== undefined && m[4] === "206" && t - last < 10) continue; n.set(path, (n.get(path) ?? 0) + 1);
  }
  if (!n.size) throw new CantCount("This log has no PDF downloads by people. Check that it covers the right website and days.");
  return { kind: "log", from: "web server log", rows: [...n].map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count), skipped, note: skipped ? `${skipped} lines left out: robots, or files that were not sent.` : "" };
}
function fromTable(rows: string[][]): Report {
  const wide = Math.max(0, ...rows.map((r) => r.length)), cols = Array.from({ length: wide }, (_, i) => i), hits = cols.map((i) => rows.filter((r) => isPdf(r[i] ?? "")).length), col = hits.indexOf(Math.max(...hits));
  if (!wide || !hits[col]) throw new CantCount("No PDF names were found in this file. It needs one column with file names or addresses that end in .pdf, and one with how many times each was opened.");
  const first = rows.findIndex((r) => isPdf(r[col] ?? "")), body = rows.slice(first), names = [...rows.slice(0, first)].reverse().find((r) => r.filter((c) => c && number(c) === null).length > 1) ?? [];
  const can = cols.filter((i) => i !== col && body.filter((r) => isPdf(r[col] ?? "") && number(r[i] ?? "") !== null).length >= 0.8 * hits[col]);
  if (!can.length) throw new CantCount("The PDF names were found, but no column with counts beside them.");
  // People or downloads are wanted. A column of times, rates or bytes is not.
  const score = (i: number) => { const h = (names[i] ?? "").toLowerCase(); return /download|file_download/.test(h) ? 5 : /event count|clicks|hits|requests/.test(h) ? 4 : /views|opens|sessions|visits|count|total/.test(h) ? 3 : /users|visitors|people/.test(h) ? 2 : /rate|time|seconds|bytes|size|year|rank|id\b|value|per /.test(h) ? -1 : 1; }, count = can.reduce((a, b) => (score(b) > score(a) ? b : a));
  const n = new Map<string, number>(); let skipped = 0; for (const r of body) { const p = r[col] ?? "", c = number(r[count] ?? ""); if (!isPdf(p) || c === null) { skipped++; continue; } const k = p.replace(/[?#].*$/, ""); n.set(k, (n.get(k) ?? 0) + c); }
  return { kind: "table", from: names[count] || `column ${count + 1}`, rows: [...n].map(([path, c]) => ({ path, count: c })).sort((a, b) => b.count - a.count), skipped, note: skipped ? `${skipped} rows left out: not a PDF, or no count.` : "" };
}

export const nameKey = (s: string) => { let t = s; try { t = decodeURIComponent(s); } catch { /* Keep the name as it is. */ } return t.replace(/[?#].*$/, "").split(/[\\/]/).pop()!.normalize("NFKC").toLowerCase().replace(/\.pdf$/, "").replace(/[\s_+-]+/g, "-").replace(/^-|-$/g, ""); };
export type Match = { id: string; count: number | null; paths: string[] };
/** Puts counts to documents by file name. Nothing is dropped: what has no match on either side is given back. */
export function match(docs: { id: string; name: string }[], rows: Row[]): { docs: Match[]; missing: Row[]; total: number } {
  const by = new Map<string, Row[]>(); for (const r of rows) { const k = nameKey(r.path); by.set(k, [...(by.get(k) ?? []), r]); }
  const used = new Set<string>(), out = docs.map((d) => { const k = nameKey(d.name), r = by.get(k); if (r) used.add(k); return { id: d.id, count: r ? r.reduce((n, x) => n + x.count, 0) : null, paths: r?.map((x) => x.path) ?? [] }; });
  return { docs: out, missing: rows.filter((r) => !used.has(nameKey(r.path))), total: rows.reduce((n, r) => n + r.count, 0) };
}
/** How much of all downloads the first documents in the list cover. */
export const covered = (counts: number[], total: number): number[] => { let n = 0; return counts.map((c) => (total ? (n += c) / total : 0)); };

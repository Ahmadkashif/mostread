/** Compares our reading of a PDF with the tags its publisher put in. Use: node eval/score.ts <folder of PDFs> [--each] */
import fs from "node:fs";
import path from "node:path";
import { layOut, type Block } from "../src/engine/layout.ts";
import { openPdf } from "../src/engine/open.ts";
import { type PageRead, type Piece, readPage } from "../src/engine/page.ts";
import { isMark, isNode, type Node, readTree } from "../src/engine/tree.ts";

const dir = process.argv[2], each = process.argv.includes("--each"), MAX = 40;
type Tag = { head: number; list: boolean; table: boolean; order: number; el: number };
const none: Tag = { head: 0, list: false, table: false, order: -1, el: -1 };

/** What the publisher's tags say about each piece of text. */
function truth(tree: Node, pages: PageRead[]) {
  const at = new Map<string, Tag>(); let order = 0, el = 0;
  const go = (n: Node, t: Tag) => {
    let now = t; const h = /^H([1-6])?$/.exec(n.type);
    if (h) now = { ...now, head: +(h[1] ?? 1), el: ++el }; else if (n.type === "L") now = { ...now, list: true }; else if (n.type === "Table") now = { ...now, table: true, list: false }; else if (n.type === "P" || n.type === "LI" || n.type === "TD" || n.type === "TH") now = { ...now, el: ++el };
    if (n.type === "Figure") return;
    for (const k of n.kids) { if (isNode(k)) go(k, now); else if (isMark(k)) at.set(`${k.page}/${k.stream ?? "page"}/${k.mcid}`, { ...now, order: order++ }); }
  };
  go(tree, none);
  return (p: Piece, page: number) => { if (!p.was || p.artifact) return null; const u = pages[page].units[p.was.unit]; return at.get(`${page}/${u.form?.ref?.toString() ?? "page"}/${p.was.mcid}`) ?? null; };
}
type Guess = (page: number, p: Piece) => Tag;
function ours(pages: PageRead[]): Guess {
  const m = new Map<string, Tag>(); let order = 0, el = 0;
  const put = (b: Block, items: number[], t: Partial<Tag>) => { el++; for (const i of items) if (i >= 0) m.set(`${b.page}/${i}`, { ...none, ...t, order: order++, el }); };
  for (const p of layOut(pages).pages) for (const b of p.blocks) {
    if (b.rows) b.rows.flat().forEach((c) => put(b, c.items, { table: true })); else if (b.list) b.list.forEach((l) => put(b, [...l.label, ...l.body], { list: true })); else put(b, b.items, { head: /^H/.test(b.kind) ? +b.kind[1] : 0 });
  }
  return (page, p) => m.get(`${page}/${p.id}`) ?? none;
}
/** The simple way: bigger letters are headings, a bullet makes a list, wide gaps make a table, and read from top to bottom. */
function simple(pages: PageRead[]): Guess {
  const size = new Map<number, number>(); for (const p of pages) for (const x of p.pieces) if (x.kind === "text") { const k = Math.round(x.size); size.set(k, (size.get(k) ?? 0) + x.text.length); }
  const body = [...size].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10, m = new Map<string, Tag>(); let order = 0, el = 0;
  pages.forEach((p, page) => {
    const t = p.pieces.filter((x) => x.kind === "text" && x.text.trim()).sort((a, b) => a.base - b.base || a.x0 - b.x0), rows: Piece[][] = [];
    for (const x of t) { const r = rows.at(-1); if (r && Math.abs(r[0].base - x.base) < 2) r.push(x); else rows.push([x]); }
    const parts = rows.map((r) => { r.sort((a, b) => a.x0 - b.x0); let n = 1; for (let i = 1; i < r.length; i++) if (r[i].x0 - r[i - 1].x1 > 1.5 * r[i].size) n++; return n; });
    rows.forEach((r, i) => { el++; const wide = (k: number) => (parts[k] ?? 0) >= 2, table = wide(i) && ((wide(i - 1) && wide(i + 1)) || (wide(i - 1) && wide(i - 2)) || (wide(i + 1) && wide(i + 2))); for (const x of r) m.set(`${page}/${x.id}`, { head: r[0].size > body * 1.1 ? 1 : 0, list: /^\s*[•●○▪■*–-]/.test(r[0].text), table, order: order++, el }); });
  });
  return (page, p) => m.get(`${page}/${p.id}`) ?? none;
}
type Count = { tp: number; fp: number; fn: number }; const zero = (): Count => ({ tp: 0, fp: 0, fn: 0 });
const f1 = (c: Count) => (c.tp + c.fp + c.fn ? (2 * c.tp) / (2 * c.tp + c.fp + c.fn) : NaN), pct = (x: number) => (Number.isNaN(x) ? "  - " : `${Math.round(x * 100)}%`.padStart(4));
type Score = { head: Count; list: Count; table: Count; pairs: number; right: number };
const fresh = (): Score => ({ head: zero(), list: zero(), table: zero(), pairs: 0, right: 0 });

const all = { ours: [] as Score[], simple: [] as Score[] }; let used = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".pdf")).sort()) {
  let pages: PageRead[], tree: Node | null; try { const d = await openPdf(fs.readFileSync(path.join(dir, f))); tree = readTree(d); pages = Array.from({ length: Math.min(MAX, d.getPageCount()) }, (_, i) => readPage(d, i)); } catch (e) { console.log(f, "not read:", (e as Error).message); continue; }
  if (!tree) { console.log(f, "has no tags"); continue; }
  const t = truth(tree, pages), text: { page: number; p: Piece; t: Tag }[] = []; pages.forEach((pg, page) => { for (const p of pg.pieces) if (p.kind === "text" && p.text.trim()) { const x = t(p, page); if (x) text.push({ page, p, t: x }); } });
  const has = { head: text.some((x) => x.t.head), list: text.some((x) => x.t.list), table: text.some((x) => x.t.table) }; if (!has.head && !has.list && !has.table) { console.log(f, "has tags, but only plain text"); continue; }
  used++;
  for (const [who, g] of [["ours", ours(pages)], ["simple", simple(pages)]] as const) {
    const s = fresh(), rows = text.map((x) => ({ ...x, g: g(x.page, x.p), n: x.p.text.replace(/\s/g, "").length }));
    if (has.head) {
      const group = (key: (r: (typeof rows)[number]) => number, on: (r: (typeof rows)[number]) => boolean, hit: (r: (typeof rows)[number]) => boolean) => { const m = new Map<number, [number, number]>(); for (const r of rows) if (on(r)) { const e = m.get(key(r)) ?? [0, 0]; e[0] += r.n; if (hit(r)) e[1] += r.n; m.set(key(r), e); } return [...m.values()].filter((e) => e[0] > 2); };
      const real = group((r) => r.t.el, (r) => r.t.head > 0, (r) => r.g.head > 0), said = group((r) => r.g.el, (r) => r.g.head > 0, (r) => r.t.head > 0);
      s.head.tp = real.filter((e) => e[1] >= 0.8 * e[0]).length; s.head.fn = real.length - s.head.tp; s.head.fp = said.filter((e) => e[1] < 0.8 * e[0]).length;
    }
    for (const k of ["list", "table"] as const) if (has[k]) for (const r of rows) { if (r.t[k] && r.g[k]) s[k].tp += r.n; else if (r.g[k]) s[k].fp += r.n; else if (r.t[k]) s[k].fn += r.n; }
    // Reading order: of each two tagged parts that follow each other, how many follow in the same direction for us?
    const seq = [...rows].sort((a, b) => a.t.order - b.t.order), firsts = seq.filter((r, i) => i === 0 || r.t.el !== seq[i - 1].t.el); for (let i = 1; i < firsts.length; i++) if (firsts[i].page === firsts[i - 1].page) { s.pairs++; if (firsts[i].g.order > firsts[i - 1].g.order) s.right++; }
    all[who].push(s); if (each) console.log(f.padEnd(14), who.padEnd(7), "headings", pct(f1(s.head)), `(+${s.head.tp} extra ${s.head.fp} missed ${s.head.fn})`, "lists", pct(f1(s.list)), "tables", pct(f1(s.table)), "order", pct(s.right / s.pairs));
  }
}
console.log(`\n${used} documents with useful tags`);
for (const who of ["ours", "simple"] as const) { const mean = (v: number[]) => { const x = v.filter((n) => !Number.isNaN(n)); return `${pct(x.reduce((a, b) => a + b, 0) / x.length)} (${x.length})`; }; console.log(who.padEnd(7), "headings", mean(all[who].map((s) => f1(s.head))), "lists", mean(all[who].map((s) => f1(s.list))), "tables", mean(all[who].map((s) => f1(s.table))), "order", mean(all[who].map((s) => s.right / s.pairs))); }

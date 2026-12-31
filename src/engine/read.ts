import type { PDFDocument } from "@cantoo/pdf-lib";
import { join } from "./layout.ts";
import { type PageRead, readPage } from "./page.ts";
import { isMark, isNode, type Node, readTree, walk } from "./tree.ts";

export type Said = { page: number; kind: "heading" | "text" | "list" | "item" | "table" | "row" | "picture" | "link" | "field"; level?: number; say: string };
export type Opened = { doc: PDFDocument; pages: PageRead[]; tree: Node | null; wordsAt: (page: number, stream: string | null, mcid: number) => string };

/** Reads a finished file from its bytes alone, with nothing from our own notes. */
export function openTags(doc: PDFDocument): Opened {
  const pages = doc.getPages().map((_, i) => readPage(doc, i)), at = new Map<string, PageRead["pieces"]>();
  for (const p of pages) for (const x of p.pieces) if (x.was && !x.artifact) { const k = `${p.index}/${p.units[x.was.unit].form?.ref?.toString() ?? "page"}/${x.was.mcid}`; const e = at.get(k); if (e) e.push(x); else at.set(k, [x]); }
  return { doc, pages, tree: readTree(doc), wordsAt: (page, stream, mcid) => join((at.get(`${page}/${stream ?? "page"}/${mcid}`) ?? []).filter((x) => x.kind === "text")) };
}
const kindOf = { text: "edit", check: "check box", radio: "radio button", choice: "list to choose from", button: "button", sign: "signature" } as const;

/** What a screen reader gives, in order. Real screen readers differ in their wording. */
export function readAloud(o: Opened): Said[] {
  const out: Said[] = []; if (!o.tree) return out; const spots = new Map(o.pages.flatMap((p) => p.spots.map((s) => [s.dict, s] as const)));
  let page = 0;
  /** The words of a tag in one line, with links, pictures and fields said where they stand. */
  const line = (n: Node, skip?: Set<Node>): string => {
    const parts: string[] = []; let near = "";
    for (const k of n.kids) {
      if (isNode(k)) { if (skip?.has(k)) continue; const t = line(k, skip); if (!t) continue; parts.push(k.type === "Link" ? `link, ${t}` : k.type === "Figure" || k.type === "Formula" ? `graphic, ${k.alt || "no description"}` : t); }
      else if (isMark(k)) { page = k.page; const w = o.wordsAt(k.page, k.stream, k.mcid); if (w) { parts.push(w); near = w; } }
      else { page = k.page; const s = spots.get(k.annot); if (s?.kind === "field") parts.push(`${s.tip || n.alt || "no label"}, ${kindOf[s.type]}`); else if (s?.kind === "link" && !near && !n.kids.some((x) => isMark(x) || isNode(x))) parts.push(s.url || "link"); }
    }
    return (n.actual || parts.join(" ")).replace(/\s+/g, " ").trim();
  };
  const say = (kind: Said["kind"], s: string, level?: number) => { if (s.trim()) out.push({ page, kind, say: s.trim(), ...(level ? { level } : {}) }); };
  const go = (n: Node) => {
    const h = /^H([1-6])?$/.exec(n.type);
    if (h) { const t = line(n); return say("heading", `Heading level ${h[1] ?? 1}, ${t}`, +(h[1] ?? 1)); }
    if (n.type === "Figure" || n.type === "Formula") { line(n); return say("picture", `Graphic, ${n.alt || "no description"}`); }
    if (n.type === "Link") return say("link", `Link, ${line(n) || n.alt || "no words"}`);
    if (n.type === "Form") return say("field", line(n));
    if (n.type === "L") {
      const items = n.kids.filter(isNode).filter((x) => x.type === "LI"), at = out.length; say("list", `List with ${items.length} ${items.length === 1 ? "item" : "items"}`);
      for (const li of items) { const inner = [...walk(li)].filter((x) => x !== li && x.type === "L"); say("item", line(li, new Set(inner))); for (const x of inner.filter((x) => !inner.some((y) => y !== x && [...walk(y)].includes(x)))) go(x); }
      if (out[at + 1]) out[at].page = out[at + 1].page; return;
    }
    if (n.type === "Table") {
      const rows = [...walk(n)].filter((x) => x.type === "TR").map((r) => r.kids.filter(isNode)), wide = Math.max(0, ...rows.map((r) => r.reduce((k, c) => k + Math.max(1, c.colSpan || 1), 0))), heads: string[] = [], at = out.length;
      say("table", `Table with ${wide} ${wide === 1 ? "column" : "columns"} and ${rows.length} ${rows.length === 1 ? "row" : "rows"}`);
      // A cell is read with the heading of its column, which is what the header tags are for.
      for (const r of rows) { let x = 0; const parts: string[] = []; for (const c of r) { const t = line(c), w = Math.max(1, c.colSpan || 1); if (c.type === "TH" && c.scope !== "Row") for (let i = 0; i < w; i++) heads[x + i] = t; if (t) parts.push(c.type === "TD" && heads[x] ? `${heads[x]}: ${t}` : t); x += w; } say("row", parts.join("; ")); }
      if (out[at + 1]) out[at].page = out[at + 1].page; return;
    }
    if (n.kids.some((k) => isNode(k) && ["P", "H", "H1", "H2", "H3", "H4", "H5", "H6", "L", "Table", "Figure", "Sect", "Part", "Art", "Div", "Document"].includes(k.type))) { for (const k of n.kids) if (isNode(k)) go(k); else say("text", line({ ...n, kids: [k] })); return; }
    say("text", line(n));
  };
  go(o.tree); return out;
}

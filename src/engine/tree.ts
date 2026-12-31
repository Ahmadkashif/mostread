import { PDFArray, PDFDict, type PDFDocument, PDFNumber, PDFRef } from "@cantoo/pdf-lib";
import { arrOf, dictOf, get, look, N, nameOf, numOf, textOf } from "./font.ts";

export type Mark = { page: number; mcid: number; stream: string | null };
/** One tag in a PDF, as a screen reader finds it. */
export type Node = { type: string; raw: string; alt: string; hasAlt: boolean; actual: string; title: string; lang: string; scope: string; rowSpan: number; colSpan: number; kids: (Node | Mark | { page: number; annot: PDFDict })[]; dict: PDFDict };
export const isNode = (k: Node["kids"][number]): k is Node => "kids" in k;
export const isMark = (k: Node["kids"][number]): k is Mark => "mcid" in k;

export function readTree(doc: PDFDocument): Node | null {
  const c = doc.context, root = dictOf(c, doc.catalog.get(N("StructTreeRoot"))); if (!root) return null;
  const pages = new Map(doc.getPages().map((p, i) => [p.ref.toString(), i])), roles = dictOf(c, root.get(N("RoleMap"))), seen = new Set<PDFDict>();
  const std = new Set("Document Part Art Sect Div BlockQuote Caption TOC TOCI Index NonStruct Private P H H1 H2 H3 H4 H5 H6 L LI Lbl LBody Table TR TH TD THead TBody TFoot Span Quote Note Reference BibEntry Code Link Annot Ruby Warichu Figure Formula Form".split(" "));
  const role = (t: string) => { let x = t; for (let i = 0; i < 8 && !std.has(x); i++) { const n = nameOf(get(c, roles, x)); if (!n || n === x) break; x = n; } return x; };
  const pageOf = (d: PDFDict, or: number) => { const p = d.get(N("Pg")); return p instanceof PDFRef ? pages.get(p.toString()) ?? or : or; };
  const visit = (d: PDFDict, page: number, depth: number): Node => {
    seen.add(d); const raw = nameOf(get(c, d, "S")) ?? "", pg = pageOf(d, page), kids: Node["kids"] = [], K = get(c, d, "K");
    const at = [get(c, d, "A")].flatMap((x) => (x instanceof PDFArray ? x.asArray().map((y) => look(c, y)) : [x])).filter((x) => x instanceof PDFDict) as PDFDict[], attr = (k: string) => at.map((a) => get(c, a, k)).find((x) => x);
    if (depth < 200) for (const k0 of K instanceof PDFArray ? K.asArray() : K ? [K] : []) {
      const k = look(c, k0);
      if (k instanceof PDFNumber) kids.push({ page: pg, mcid: k.asNumber(), stream: null });
      else if (k instanceof PDFDict) {
        const t = nameOf(get(c, k, "Type"));
        if (t === "MCR") { const s = k.get(N("Stm")); kids.push({ page: pageOf(k, pg), mcid: numOf(get(c, k, "MCID"), -1), stream: s ? s.toString() : null }); }
        else if (t === "OBJR") { const a = dictOf(c, k.get(N("Obj"))); if (a) kids.push({ page: pageOf(k, pg), annot: a }); }
        else if (!seen.has(k)) kids.push(visit(k, pg, depth + 1));
      }
    }
    const alt = get(c, d, "Alt");
    return { type: raw ? role(raw) : "Root", raw, alt: textOf(alt).trim(), hasAlt: !!alt, actual: textOf(get(c, d, "ActualText")), title: textOf(get(c, d, "T")), lang: textOf(get(c, d, "Lang")), scope: nameOf(attr("Scope")) ?? "", rowSpan: numOf(attr("RowSpan"), 1), colSpan: numOf(attr("ColSpan"), 1), kids, dict: d };
  };
  return visit(root, 0, 0);
}
export function* walk(n: Node): Generator<Node> { yield n; for (const k of n.kids) if (isNode(k)) yield* walk(k); }
export { arrOf };

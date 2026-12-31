import * as lib from "@cantoo/pdf-lib";
import { type PDFDocument, StandardFonts, TextRenderingMode } from "@cantoo/pdf-lib";
import { viewOf } from "./page.ts";

/** A word read from the picture of a page. Places are in points from the top left of the page as shown. */
export type Word = { text: string; x0: number; y0: number; x1: number; y1: number; line: number; sure: number };
/** Puts the words that were read from a scan behind the picture, so the page looks the same and can be read. */
export async function addWords(doc: PDFDocument, index: number, words: Word[]): Promise<number> {
  const page = doc.getPage(index), font = await doc.embedFont(StandardFonts.Helvetica), { m } = viewOf(page), [a, b, c, d, tx, ty] = m, det = a * d - b * c, back = (x: number, y: number) => ({ x: (d * (x - tx) - c * (y - ty)) / det, y: (-b * (x - tx) + a * (y - ty)) / det }), r = (page.getRotation().angle * Math.PI) / 180, key = page.node.newFontDictionary("OcrF", font.ref); let n = 0;
  const can = new Set(font.getCharacterSet()), clean = (t: string) => [...t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')].filter((x) => can.has(x.codePointAt(0)!)).join("");
  const rows = new Map<number, Word[]>(); for (const w of words) rows.set(w.line, [...(rows.get(w.line) ?? []), w]);
  for (const row of rows.values()) {
    // One size and one base line for each line, so letters without tails don't jump about.
    const sorted = row.filter((w) => clean(w.text).trim() && w.x1 > w.x0 && w.y1 > w.y0).sort((x, y) => x.x0 - y.x0); if (!sorted.length) continue; const tall = [...sorted].map((w) => w.y1 - w.y0).sort((x, y) => x - y)[Math.floor(sorted.length / 2)], size = Math.max(4, Math.min(72, tall / 0.92)), base = [...sorted].map((w) => w.y1).sort((x, y) => x - y)[Math.floor(sorted.length / 2)] - 0.2 * size * (sorted.some((w) => /[gjpqy,;]/.test(w.text)) ? 1 : 0);
    sorted.forEach((w, i) => { const text = clean(w.text) + (i < sorted.length - 1 ? " " : ""), wide = font.widthOfTextAtSize(clean(w.text), size), p = back(w.x0, base), k = Math.max(20, Math.min(400, (100 * (w.x1 - w.x0)) / Math.max(0.1, wide)));
      page.pushOperators(lib.pushGraphicsState(), lib.beginText(), lib.setTextRenderingMode(TextRenderingMode.Invisible), lib.setCharacterSqueeze(k), lib.setFontAndSize(key, size), lib.setTextMatrix(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), p.x, p.y), lib.showText(font.encodeText(text)), lib.endText(), lib.popGraphicsState()); n++; });
  }
  return n;
}

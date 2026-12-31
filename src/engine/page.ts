import { PDFArray, type PDFContext, PDFDict, type PDFDocument, PDFName, type PDFPage, type PDFRef, PDFStream } from "@cantoo/pdf-lib";
import { hex, num, type Op, parse, splitJumps } from "./content.ts";
import { arrOf, bytesIn, dictOf, get, look, N, nameOf, numOf, type PdfFont, readFont, textOf } from "./font.ts";

export type Box = { x0: number; y0: number; x1: number; y1: number };
/** One thing drawn on the page. Places are in points from the top left of the page as it is shown. */
export type Piece = Box & {
  id: number; kind: "text" | "image" | "path" | "shade"; unit: number; from: number; to: number;
  text: string; size: number; bold: boolean; italic: boolean; colour: string; font: string; base: number; level: boolean; hidden: boolean; unread: number;
  /** For paths: straight rules and boxes used by tables. */
  rules: { x0: number; y0: number; x1: number; y1: number }[]; curves: number; filled: boolean;
  /** The marked content number it had before, with the stream it was in. */
  was: { mcid: number; unit: number } | null; artifact: boolean;
};
export type Unit = { ops: Op[]; resources?: PDFDict; form?: { ref: PDFRef | undefined; stream: PDFStream; name: string }; parent?: { unit: number; op: number } };
/** Links and form fields, which sit on top of the page. */
export type Spot = Box & { id: number; kind: "link" | "field"; dict: PDFDict; url: string; field: string; type: "text" | "check" | "radio" | "choice" | "button" | "sign"; tip: string; shown: boolean };
export type PageRead = { index: number; width: number; height: number; pieces: Piece[]; units: Unit[]; fonts: Map<string, PdfFont>; trouble: string[]; spots: Spot[] };

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const at = (m: M, x: number, y: number): [number, number] => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
const boxOf = (p: [number, number][]): Box => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
const matrix = (c: PDFContext, a: ReturnType<typeof look>): M => { const v = arrOf(a).map((x) => numOf(look(c, x))); return v.length === 6 ? (v as M) : [1, 0, 0, 1, 0, 0]; };

/** The page box and the change from PDF places to places on the shown page. */
export function viewOf(page: PDFPage) {
  const b = page.getCropBox(), turn = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270, { x, y, width: w, height: h } = b;
  const m: M = turn === 90 ? [0, 1, 1, 0, -y, -x] : turn === 180 ? [-1, 0, 0, 1, x + w, -y] : turn === 270 ? [0, -1, -1, 0, y + h, x + w] : [1, 0, 0, -1, -x, y + h];
  return { m, width: turn % 180 ? h : w, height: turn % 180 ? w : h };
}
export function contentsOf(page: PDFPage): Uint8Array {
  const c = page.doc.context, raw = look(c, page.node.get(N("Contents"))), parts = raw instanceof PDFArray ? raw.asArray().map((x) => look(c, x)) : [raw];
  const bytes = parts.map((p) => bytesIn(p)), out = new Uint8Array(bytes.reduce((n, b) => n + b.length + 1, 0)); let k = 0; for (const b of bytes) { out.set(b, k); k += b.length; out[k++] = 10; } return out;
}
const PAINT = new Set(["f", "F", "f*", "B", "B*", "b", "b*", "S", "s", "n"]), BUILD = new Set(["m", "l", "c", "v", "y", "h", "re"]);
const MAX_OPS = 400000;

export function spotsOf(doc: PDFDocument, page: PDFPage): Spot[] {
  const c = doc.context, { m } = viewOf(page), out: Spot[] = [];
  arrOf(look(c, page.node.get(N("Annots")))).forEach((ref, id) => {
    const d = dictOf(c, ref), sub = nameOf(get(c, d, "Subtype")); if (!d || (sub !== "Link" && sub !== "Widget")) return;
    const r = arrOf(get(c, d, "Rect")).map((x) => numOf(look(c, x))); if (r.length !== 4) return;
    const up = (k: string) => { let x: PDFDict | undefined = d; for (let i = 0; x && i < 20; i++) { const v = get(c, x, k); if (v) return v; x = dictOf(c, x.get(N("Parent"))); } };
    const names: string[] = []; { let x: PDFDict | undefined = d; for (let i = 0; x && i < 20; i++) { const t = textOf(get(c, x, "T")); if (t) names.unshift(t); x = dictOf(c, x.get(N("Parent"))); } }
    const ft = nameOf(up("FT")), ff = numOf(up("Ff")), flags = numOf(get(c, d, "F")), a = dictOf(c, d.get(N("A")));
    out.push({ ...boxOf([at(m, r[0], r[1]), at(m, r[2], r[3])]), id, kind: sub === "Link" ? "link" : "field", dict: d, url: textOf(get(c, a, "URI")), field: names.join("."), tip: textOf(up("TU")).trim(), shown: (flags & 2) === 0,
      type: ft === "Btn" ? (ff & 65536 ? "button" : ff & 32768 ? "radio" : "check") : ft === "Ch" ? "choice" : ft === "Sig" ? "sign" : "text" });
  });
  return out;
}
type Edge = { x0: number; x1: number; blank: boolean };
/** Cut one text command into several at the given letters. It draws the same. */
function cutText(o: Op, font: PdfFont, where: number[]): Op[] {
  const list = o.args[0]?.t === "arr" ? o.args[0].v : o.args.slice(0, 1), parts: string[][] = [[]]; let n = 0, w = 0;
  for (const x of list) {
    if (x.t !== "str") { parts.at(-1)!.push(x.raw); continue; }
    const chars = font.decode(x.v), step = chars.length ? Math.max(1, Math.floor(x.v.length / chars.length)) : 1; let from = 0;
    for (let k = 0; k < chars.length; k++, n++) if (where[w] === n) { if (k > from) parts.at(-1)!.push(hex(x.v.subarray(from * step, k * step))); parts.push([]); from = k; w++; }
    if (chars.length > from) parts.at(-1)!.push(hex(x.v.subarray(from * step, chars.length * step)));
  }
  return parts.filter((p) => p.length).map((p) => parse(new TextEncoder().encode(`[${p.join(" ")}] TJ`))[0]);
}
/** Reads the page. Text is first cut where a link starts or ends and at wide gaps, so each part can have its own tag. */
export function readPage(doc: PDFDocument, index: number): PageRead {
  const spots = spotsOf(doc, doc.getPage(index)), links = spots.filter((s) => s.kind === "link"), plan = new Map<number, Map<number, Op[]>>();
  const first = pass(doc, index, spots, undefined, (unit, op, o, font, e, box, size) => {
    const w: number[] = [];
    for (let k = 1; k < e.length; k++) {
      const mid = (a: Edge) => (a.x0 + a.x1) / 2, inside = (a: Edge, l: Box) => mid(a) > l.x0 && mid(a) < l.x1;
      if (links.some((l) => l.y0 < (box.y0 + box.y1) / 2 && l.y1 > (box.y0 + box.y1) / 2 && inside(e[k - 1], l) !== inside(e[k], l) && !(e[k].blank && e[k - 1].blank))) { w.push(k); continue; }
      if (!e[k].blank && e[k - 1].blank) { let j = k - 1; while (j > 0 && e[j - 1].blank) j--; if (j > 0 && e[k].x0 - e[j].x0 > 1.6 * size) w.push(k); }
    }
    if (w.length) (plan.get(unit) ?? plan.set(unit, new Map()).get(unit)!).set(op, cutText(o, font, w));
  });
  if (!plan.size) return first;
  return pass(doc, index, spots, first.units.map((u, i) => { const p = plan.get(i); return p ? u.ops.flatMap((o, k) => p.get(k) ?? [o]) : u.ops; }));
}
type Cutter = (unit: number, op: number, o: Op, font: PdfFont, edges: Edge[], box: Box, size: number) => void;
function pass(doc: PDFDocument, index: number, spots: Spot[], ready?: Op[][], cutter?: Cutter): PageRead {
  const page = doc.getPage(index), c = doc.context, view = viewOf(page), pieces: Piece[] = [], units: Unit[] = [], fonts = new Map<string, PdfFont>(), trouble = new Set<string>();
  const cache = new Map<PDFDict | undefined, PdfFont>(); let total = 0;
  const add = (p: Partial<Piece> & Box & Pick<Piece, "kind" | "unit" | "from" | "to">) => { const q: Piece = { id: pieces.length, text: "", size: 0, bold: false, italic: false, colour: "", font: "", base: p.y1, level: true, hidden: false, unread: 0, rules: [], curves: 0, filled: false, was: null, artifact: false, ...p }; pieces.push(q); return q; };

  const run = (u: number, start: M, depth: number, outer: Piece["was"], outerArtifact: boolean, startColour: string) => {
    const { ops, resources } = units[u]; total += ops.length; if (total > MAX_OPS) { trouble.add("This page has too many drawing commands to read."); return; }
    const res = (kind: string, name: string) => dictOf(c, resources?.get(N(kind)))?.get(N(name));
    let g = { m: start, font: undefined as PdfFont | undefined, size: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0, mode: 0, fill: startColour }; const stack: (typeof g)[] = [];
    let tm: M = [1, 0, 0, 1, 0, 0], lm = tm, path: [number, number][] = [], subs: [number, number][][] = [], rects: Box[] = [], curves = 0, first = -1;
    const marks: { mcid: number; art: boolean }[] = [];
    const was = () => { for (let i = marks.length - 1; i >= 0; i--) if (marks[i].mcid >= 0) return { mcid: marks[i].mcid, unit: u }; return outer; };
    const art = () => outerArtifact || marks.some((m) => m.art);
    ops.forEach((o, i) => {
      const a = o.args, n = (k: number) => num(a[k]);
      if (BUILD.has(o.op)) {
        if (first < 0) first = i; const P = (k: number) => at(g.m, n(k), n(k + 1));
        if (o.op === "m") { path = [P(0)]; subs.push(path); } else if (o.op === "l") { if (!path.length) subs.push(path); path.push(P(0)); }
        else if (o.op === "re") { const [x, y, w, h] = [n(0), n(1), n(2), n(3)], b = boxOf([at(g.m, x, y), at(g.m, x + w, y + h), at(g.m, x + w, y), at(g.m, x, y + h)]); rects.push(b); subs.push([[b.x0, b.y0], [b.x1, b.y1]]); path = []; }
        else if (o.op !== "h") { curves++; if (!path.length) subs.push(path); path.push(P(o.op === "c" ? 4 : 2)); }
        return;
      }
      if (PAINT.has(o.op)) {
        const all = subs.flat();
        if (o.op !== "n" && all.length) {
          const b = boxOf(all), rules = [...rects]; for (const s of subs) for (let k = 1; k < s.length; k++) { const l = boxOf([s[k - 1], s[k]]); if (l.x1 - l.x0 < 1.5 || l.y1 - l.y0 < 1.5) rules.push(l); }
          add({ ...b, kind: "path", unit: u, from: first, to: i, rules: rules.slice(0, 2000), curves, filled: /[fFbB]/.test(o.op), colour: g.fill, was: was(), artifact: art() });
        }
        path = []; subs = []; rects = []; curves = 0; first = -1; return;
      }
      switch (o.op) {
        case "q": stack.push({ ...g }); break;
        case "Q": g = stack.pop() ?? g; break;
        case "cm": g.m = mul([n(0), n(1), n(2), n(3), n(4), n(5)], g.m); break;
        case "BT": tm = lm = [1, 0, 0, 1, 0, 0]; break;
        case "Tf": { const name = a[0]?.t === "name" ? a[0].v : "", d = dictOf(c, res("Font", name)); let f = cache.get(d); if (!f) { try { f = readFont(c, d); } catch { f = readFont(c, undefined); trouble.add("A font in this file is broken."); } cache.set(d, f); fonts.set(f.name || name, f); } g.font = f; g.size = n(1); break; }
        case "Tc": g.tc = n(0); break; case "Tw": g.tw = n(0); break; case "Tz": g.th = n(0) / 100; break; case "TL": g.tl = n(0); break; case "Ts": g.rise = n(0); break; case "Tr": g.mode = n(0); break;
        case "Td": lm = mul([1, 0, 0, 1, n(0), n(1)], lm); tm = lm; break;
        case "TD": g.tl = -n(1); lm = mul([1, 0, 0, 1, n(0), n(1)], lm); tm = lm; break;
        case "Tm": lm = tm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
        case "T*": lm = mul([1, 0, 0, 1, 0, -g.tl], lm); tm = lm; break;
        case "g": case "rg": case "k": case "sc": case "scn": g.fill = `${a.length}:${a.map((x) => (x.t === "num" ? Math.round(x.v * 20) / 20 : x.raw)).join(" ")}`; break;
        case "cs": g.fill = "0"; break;
        case "gs": { const d = dictOf(c, res("ExtGState", a[0]?.t === "name" ? a[0].v : "")), f = arrOf(get(c, d, "Font")); if (f.length === 2) { const fd = dictOf(c, f[0]); g.font = cache.get(fd) ?? readFont(c, fd); g.size = numOf(look(c, f[1])); } break; }
        case "Tj": case "TJ": {
          const f = g.font; if (!f) break;
          const list = a[0]?.t === "arr" ? a[0].v : a.slice(0, 1), begin = tm; let text = "", unread = 0, end = tm, seen = false, start: M | null = null; const edges: Edge[] = [];
          for (const x of list) {
            if (x.t === "num") { const d = (-x.v / 1000) * g.size * g.th; tm = mul([1, 0, 0, 1, d, 0], tm); if (seen && -x.v > 180 && text && !/\s$/.test(text)) text += " "; continue; }
            if (x.t !== "str") continue;
            for (const ch of f.decode(x.v)) {
              const blank = ch.text.trim() === "" && ch.text !== ""; if (!blank && !start) start = tm;
              if (!ch.text) unread++; text += ch.text; seen = true; const x0 = cutter ? at(mul(tm, g.m), 0, 0)[0] : 0;
              tm = mul([1, 0, 0, 1, (ch.width * g.size + g.tc + (ch.space ? g.tw : 0)) * g.th, 0], tm); if (!blank) end = tm; if (cutter) edges.push({ x0, x1: at(mul(tm, g.m), 0, 0)[0], blank });
            }
          }
          if (!seen) break;
          const s = mul([g.size * g.th, 0, 0, g.size, 0, g.rise], mul(start ?? begin, g.m)), e = mul([g.size * g.th, 0, 0, g.size, 0, g.rise], mul(start ? end : tm, g.m));
          const b = boxOf([at(s, 0, -f.descent), at(s, 0, f.ascent), at(e, 0, -f.descent), at(e, 0, f.ascent)]), tall = Math.hypot(s[2], s[3]);
          const level = Math.abs(s[1]) < 0.05 * Math.abs(s[0] || 1) && s[0] > 0;
          if (cutter && level) cutter(u, i, o, f, edges, b, tall);
          add({ ...b, kind: "text", unit: u, from: i, to: i, text, size: tall, bold: f.bold || g.mode === 2, italic: f.italic, colour: g.fill, font: f.name, base: s[5], level, hidden: g.mode === 3 || g.mode === 7, unread, was: was(), artifact: art() });
          break;
        }
        case "BI": { const b = boxOf([at(g.m, 0, 0), at(g.m, 1, 1), at(g.m, 1, 0), at(g.m, 0, 1)]); add({ ...b, kind: "image", unit: u, from: i, to: i, was: was(), artifact: art() }); break; }
        case "sh": add({ x0: 0, y0: 0, x1: 0, y1: 0, kind: "shade", unit: u, from: i, to: i, was: was(), artifact: art() }); break;
        case "Do": {
          const name = a[0]?.t === "name" ? a[0].v : "", raw = res("XObject", name), x = look(c, raw); if (!(x instanceof PDFStream)) break;
          if (nameOf(get(c, x.dict, "Subtype")) === "Image") { const b = boxOf([at(g.m, 0, 0), at(g.m, 1, 1), at(g.m, 1, 0), at(g.m, 0, 1)]); add({ ...b, kind: "image", unit: u, from: i, to: i, was: was(), artifact: art() }); break; }
          if (depth > 8) { trouble.add("Drawings are nested too deep to read."); break; }
          let inner: Op[]; try { inner = ready?.[units.length] ?? splitJumps(parse(bytesIn(x))); } catch { trouble.add("A drawing in this file is broken."); break; }
          units.push({ ops: inner, resources: dictOf(c, x.dict.get(N("Resources"))) ?? resources, form: { ref: raw as PDFRef, stream: x, name }, parent: { unit: u, op: i } });
          run(units.length - 1, mul(matrix(c, get(c, x.dict, "Matrix")), g.m), depth + 1, was(), art(), g.fill); break;
        }
        case "BMC": marks.push({ mcid: -1, art: a[0]?.t === "name" && a[0].v === "Artifact" }); break;
        case "BDC": {
          const p = a[1]; let id = -1;
          if (p?.t === "dict") { const v = p.v.get("MCID"); if (v?.t === "num") id = v.v; } else if (p?.t === "name") { const d = dictOf(c, res("Properties", p.v)); const v = get(c, d, "MCID"); if (v) id = numOf(v, -1); }
          marks.push({ mcid: id, art: a[0]?.t === "name" && a[0].v === "Artifact" }); break;
        }
        case "EMC": marks.pop(); break;
      }
    });
  };
  let ops: Op[] = []; try { ops = ready?.[0] ?? splitJumps(parse(contentsOf(page))); } catch { trouble.add("This page is broken and could not be read."); }
  units.push({ ops, resources: page.node.Resources() });
  run(0, view.m, 0, null, false, "1:0");
  return { index, width: view.width, height: view.height, pieces, units, fonts, trouble: [...trouble], spots };
}
export const isName = (o: unknown): o is PDFName => o instanceof PDFName;
export { PDFDict };

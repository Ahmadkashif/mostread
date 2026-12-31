import { decodePDFRawStream, PDFArray, type PDFContext, PDFDict, PDFHexString, PDFName, PDFNumber, type PDFObject, PDFRawStream, PDFRef, PDFStream, PDFString } from "@cantoo/pdf-lib";
import { Font as Metrics, FontNames } from "@pdf-lib/standard-fonts";
import { glyphs } from "./glyphs.ts";
import { parse, type Token } from "./content.ts";

export const N = (s: string) => PDFName.of(s);
export const look = (c: PDFContext, o: PDFObject | undefined) => { let x = o; for (let i = 0; x instanceof PDFRef && i < 20; i++) x = c.lookup(x); return x; };
export const get = (c: PDFContext, d: PDFDict | undefined, k: string) => look(c, d?.get(N(k)));
export const dictOf = (c: PDFContext, o: PDFObject | undefined) => { const x = look(c, o); return x instanceof PDFDict ? x : x instanceof PDFStream ? x.dict : undefined; };
export const numOf = (o: PDFObject | undefined, or = 0) => (o instanceof PDFNumber ? o.asNumber() : or);
export const nameOf = (o: PDFObject | undefined) => (o instanceof PDFName ? o.decodeText() : undefined);
export const textOf = (o: PDFObject | undefined) => { try { return o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : ""; } catch { return ""; } };
export const arrOf = (o: PDFObject | undefined) => (o instanceof PDFArray ? o.asArray() : []);
export function bytesIn(s: PDFObject | undefined): Uint8Array {
  if (!(s instanceof PDFStream)) return new Uint8Array();
  return s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : (s as unknown as { getUnencodedContents?: () => Uint8Array }).getUnencodedContents?.() ?? s.getContents();
}

export type Char = { code: number; text: string; width: number; space: boolean };
export type PdfFont = { name: string; bold: boolean; italic: boolean; embedded: boolean; decode: (b: Uint8Array) => Char[]; ascent: number; descent: number };

const std = (() => {
  const m: Record<number, string> = {}; for (let i = 32; i < 127; i++) m[i] = String.fromCharCode(i); m[39] = "\u2019"; m[96] = "\u2018";
  const hi = "¡¢£⁄¥ƒ§¤'“«‹›ﬁﬂ –†‡· ¶•‚„”»…‰ ¿ `´ˆ˜¯˘˙¨ ˚¸ ˝˛ˇ—"; [...hi].forEach((c, i) => { if (c !== " ") m[161 + i] = c; });
  Object.assign(m, { 225: "Æ", 227: "ª", 232: "Ł", 233: "Ø", 234: "Œ", 235: "º", 241: "æ", 245: "ı", 248: "ł", 249: "ø", 250: "œ", 251: "ß" }); return m;
})();
const table = (enc: string) => { const d = new TextDecoder(enc), m: Record<number, string> = {}; for (let i = 32; i < 256; i++) m[i] = d.decode(Uint8Array.of(i)); return m; };
const win = { ...table("windows-1252"), 173: "-", 160: " " } as Record<number, string>, mac = table("macintosh");
/** Dingbats used as bullets and boxes, by their code. */
const zapf: Record<number, string> = { 33: "✁", 51: "✓", 52: "✔", 53: "✕", 54: "✖", 56: "✘", 108: "●", 109: "❍", 110: "■", 111: "❑", 112: "❒", 113: "❑", 114: "❒", 115: "▲", 116: "▼", 117: "◆", 118: "❖", 216: "➢", 252: "➣" };
const symbolBullets: Record<number, string> = { 183: "•", 167: "▪", 168: "□", 111: "□", 113: "❑", 216: "➢", 118: "❖", 252: "✓", 254: "☑", 110: "■", 108: "●", 224: "→", 240: "⇨" };

export function glyphText(name: string): string {
  const base = name.split(".")[0], g = glyphs.get(base); if (g) return g;
  let m = /^uni((?:[0-9A-F]{4})+)$/i.exec(base); if (m) return m[1].match(/.{4}/g)!.map((h) => String.fromCharCode(parseInt(h, 16))).join("");
  m = /^u([0-9A-F]{4,6})$/i.exec(base); if (m && parseInt(m[1], 16) < 0x110000) return String.fromCodePoint(parseInt(m[1], 16));
  if (base.includes("_")) return base.split("_").map(glyphText).join("");
  return "";
}

const utf16 = (b: Uint8Array) => { let s = ""; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] * 256 + b[i + 1]); return b.length === 1 ? String.fromCharCode(b[0]) : s; };
const value = (b: Uint8Array) => b.reduce((n, x) => n * 256 + x, 0);
export function readCMap(bytes: Uint8Array) {
  const map = new Map<number, string>(), sizes = new Set<number>();
  const S = (t: Token | undefined) => (t?.t === "str" ? t.v : new Uint8Array());
  for (const o of parse(bytes)) {
    if (o.op === "endcodespacerange") for (const a of o.args) sizes.add(S(a).length);
    if (o.op === "endbfchar") for (let i = 0; i + 1 < o.args.length; i += 2) map.set(value(S(o.args[i])), utf16(S(o.args[i + 1])));
    if (o.op === "endbfrange") for (let i = 0; i + 2 < o.args.length; i += 3) {
      const a = value(S(o.args[i])), z = Math.min(value(S(o.args[i + 1])), a + 65535), to = o.args[i + 2];
      if (to.t === "arr") to.v.forEach((x, k) => { if (a + k <= z) map.set(a + k, utf16(S(x))); });
      else { const s = utf16(S(to)); if (s) for (let k = a; k <= z; k++) map.set(k, s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + k - a)); }
    }
  }
  return { map, two: sizes.size ? [...sizes].some((s) => s >= 2) : undefined };
}

const metrics = new Map<string, Metrics>();
function standard(name: string): Metrics | undefined {
  const n = name.toLowerCase(), b = /bold|black|heavy/.test(n), i = /ital|obli/.test(n);
  const f = /symbol/.test(n) ? FontNames.Symbol : /dingbat/.test(n) ? FontNames.ZapfDingbats : /cour/.test(n) ? (b ? (i ? FontNames.CourierBoldOblique : FontNames.CourierBold) : i ? FontNames.CourierOblique : FontNames.Courier)
    : /times|roman|serif|georgia|garamond/.test(n) && !/sans/.test(n) ? (b ? (i ? FontNames.TimesRomanBoldItalic : FontNames.TimesRomanBold) : i ? FontNames.TimesRomanItalic : FontNames.TimesRoman)
    : b ? (i ? FontNames.HelveticaBoldOblique : FontNames.HelveticaBold) : i ? FontNames.HelveticaOblique : FontNames.Helvetica;
  if (!metrics.has(f)) metrics.set(f, Metrics.load(f)); return metrics.get(f);
}
const names = new Map<string, string>(); for (const [k, v] of glyphs) if (!names.has(v)) names.set(v, k); for (const k of ["space", "hyphen", "bullet"]) names.set(glyphs.get(k)!, k);

export function readFont(c: PDFContext, d: PDFDict | undefined): PdfFont {
  const base = nameOf(get(c, d, "BaseFont")) ?? "", sub = nameOf(get(c, d, "Subtype")), name = base.replace(/^[A-Z]{6}\+/, "");
  const child = sub === "Type0" ? dictOf(c, arrOf(get(c, d, "DescendantFonts"))[0]) : undefined, desc = dictOf(c, (child ?? d)?.get(N("FontDescriptor")));
  const flags = numOf(get(c, desc, "Flags")), weight = numOf(get(c, desc, "FontWeight"));
  const bold = /bold|black|heavy|semibold|demi/i.test(name) || weight >= 600 || (flags & 262144) > 0, italic = /ital|obli/i.test(name) || (flags & 64) > 0;
  const embedded = sub === "Type3" || !!(desc && ["FontFile", "FontFile2", "FontFile3"].some((k) => desc.get(N(k))));
  const tu = get(c, d, "ToUnicode"); let cmap: ReturnType<typeof readCMap> | undefined; try { if (tu instanceof PDFStream) cmap = readCMap(bytesIn(tu)); } catch { /* A broken map is the same as none. */ }
  const asc = numOf(get(c, desc, "Ascent"), 750) || 750, dsc = numOf(get(c, desc, "Descent"), -220) || -220;
  const common = { name, bold, italic, embedded, ascent: Math.min(Math.abs(asc), 1000) / 1000, descent: Math.min(Math.abs(dsc), 350) / 1000 };
  const fine = (s: string | undefined) => (s && !/^[\ufffd\u0000]+$/.test(s) ? s.replace(/\u0000/g, "") : "");
  if (sub === "Type0") {
    const dw = numOf(get(c, child, "DW"), 1000), w = new Map<number, number>(), W = arrOf(get(c, child, "W"));
    for (let i = 0; i < W.length;) {
      const a = numOf(look(c, W[i])), next = look(c, W[i + 1]);
      if (next instanceof PDFArray) { next.asArray().forEach((x, k) => w.set(a + k, numOf(look(c, x)))); i += 2; }
      else { const z = Math.min(numOf(next), a + 65535), v = numOf(look(c, W[i + 2])); for (let k = a; k <= z; k++) w.set(k, v); i += 3; }
    }
    return { ...common, decode: (b) => { const out: Char[] = []; for (let i = 0; i + 1 < b.length; i += 2) { const code = b[i] * 256 + b[i + 1]; out.push({ code, text: fine(cmap?.map.get(code)), width: (w.get(code) ?? dw) / 1000, space: false }); } return out; } };
  }
  const enc = get(c, d, "Encoding"), encD = enc instanceof PDFDict ? enc : undefined, baseEnc = nameOf(enc) ?? nameOf(get(c, encD, "BaseEncoding")), symbolic = (flags & 4) > 0, dingbat = /dingbat/i.test(name), symbol = /symbol|wingding|webding/i.test(name);
  const map: Record<number, string> = { ...(dingbat ? zapf : baseEnc === "MacRomanEncoding" ? mac : baseEnc === "WinAnsiEncoding" || sub === "TrueType" ? win : !embedded && !symbolic ? win : std) }, glyph: Record<number, string> = {};
  if (symbol) Object.assign(map, symbolBullets);
  let at = 0; for (const x of arrOf(get(c, encD, "Differences"))) { const o = look(c, x); if (o instanceof PDFNumber) at = o.asNumber(); else { const n = nameOf(o) ?? ""; glyph[at] = n; const t = glyphText(n); if (t) map[at] = t; else if (/^(g|cid|glyph|c|a)?\d+$/i.test(n)) delete map[at]; at++; } }
  const first = numOf(get(c, d, "FirstChar")), widths = arrOf(get(c, d, "Widths")).map((x) => numOf(look(c, x))), missing = numOf(get(c, desc, "MissingWidth")), scale = sub === "Type3" ? Math.abs(numOf(look(c, arrOf(get(c, d, "FontMatrix"))[0]), 0.001)) : 0.001, m = widths.length ? undefined : standard(name);
  const one = Array.from({ length: 256 }, (_, code): Char => {
    const text = fine(cmap?.map.get(code)) || (cmap && embedded && symbolic && !symbol && cmap.map.size > 0 && !glyph[code] ? "" : map[code] ?? "");
    const width = m ? (m.getWidthOfGlyph(glyph[code] || names.get(map[code] ?? "") || "space") ?? 500) / 1000 : (widths[code - first] ?? missing) * scale;
    return { code, text, width, space: code === 32 };
  });
  return { ...common, decode: (b) => Array.from(b, (x) => one[x]) };
}

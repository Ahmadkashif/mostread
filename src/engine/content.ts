/** A page's drawing commands, read into a list and written back unchanged. */
export type Token =
  | { t: "num"; v: number; raw: string } | { t: "name"; v: string; raw: string } | { t: "str"; v: Uint8Array; raw: string }
  | { t: "arr"; v: Token[]; raw: string } | { t: "dict"; v: Map<string, Token>; raw: string } | { t: "word"; v: string; raw: string };
export type Op = { op: string; args: Token[]; raw: string };

const SPACE = new Set([0, 9, 10, 12, 13, 32]), DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
const lat = (b: Uint8Array, from: number, to: number) => { let s = ""; for (let i = from; i < to; i++) s += String.fromCharCode(b[i]); return s; };

class Reader {
  i = 0; readonly b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  space() { for (;;) { while (SPACE.has(this.b[this.i])) this.i++; if (this.b[this.i] !== 37) return; while (this.i < this.b.length && this.b[this.i] !== 10 && this.b[this.i] !== 13) this.i++; } }
  token(depth = 0): Token | null {
    this.space();
    const { b } = this, start = this.i, c = b[start];
    if (start >= b.length || depth > 60) return null;
    const raw = () => lat(b, start, this.i);
    if (c === 47) { this.i++; while (this.i < b.length && !SPACE.has(b[this.i]) && !DELIM.has(b[this.i])) this.i++; const r = raw(); return { t: "name", v: r.slice(1).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), raw: r }; }
    if (c === 40) return { t: "str", v: this.literal(), raw: raw() };
    if (c === 60 && b[start + 1] === 60) {
      this.i += 2; const v = new Map<string, Token>();
      for (;;) { this.space(); if (this.i >= b.length) break; if (b[this.i] === 62) { this.i += 2; break; } const k = this.token(depth + 1), x = this.token(depth + 1); if (!k || !x) break; if (k.t === "name") v.set(k.v, x); }
      return { t: "dict", v, raw: raw() };
    }
    if (c === 60) {
      this.i++; let h = ""; while (this.i < b.length && b[this.i] !== 62) { const ch = String.fromCharCode(b[this.i++]); if (/[0-9a-fA-F]/.test(ch)) h += ch; } this.i++;
      if (h.length % 2) h += "0"; const v = new Uint8Array(h.length / 2); for (let k = 0; k < v.length; k++) v[k] = parseInt(h.slice(k * 2, k * 2 + 2), 16);
      return { t: "str", v, raw: raw() };
    }
    if (c === 91) { this.i++; const v: Token[] = []; for (;;) { this.space(); if (this.i >= b.length) break; if (b[this.i] === 93) { this.i++; break; } const x = this.token(depth + 1); if (!x) break; v.push(x); } return { t: "arr", v, raw: raw() }; }
    if (DELIM.has(c)) { this.i++; return { t: "word", v: "", raw: "" }; }
    while (this.i < b.length && !SPACE.has(b[this.i]) && !DELIM.has(b[this.i])) this.i++;
    const r = raw();
    if (/^[+-]*\d*\.?\d*(-\d*)?$/.test(r) && /\d/.test(r)) return { t: "num", v: parseFloat(r.replace(/^([+-])[+-]+/, "$1")) || 0, raw: r };
    return { t: "word", v: r, raw: r };
  }
  private literal() {
    const { b } = this, out: number[] = []; let depth = 1; this.i++;
    while (this.i < b.length) {
      let c = b[this.i++];
      if (c === 92) {
        c = b[this.i++];
        const e = ({ 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 } as Record<number, number>)[c];
        if (e !== undefined) out.push(e);
        else if (c >= 48 && c <= 55) { let o = c - 48; for (let k = 0; k < 2 && b[this.i] >= 48 && b[this.i] <= 55; k++) o = o * 8 + b[this.i++] - 48; out.push(o & 255); }
        else if (c === 13) { if (b[this.i] === 10) this.i++; } else if (c !== 10) out.push(c);
        continue;
      }
      if (c === 40) depth++; else if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return Uint8Array.from(out);
  }
  /** The bytes of a picture placed straight in the commands. */
  inline(): Op {
    const { b } = this, start = this.i; let args: Token[] = [];
    for (;;) { const t = this.token(); if (!t) break; if (t.t === "word" && t.v === "ID") break; args.push(t); }
    this.i++;
    for (; this.i < b.length; this.i++) if (b[this.i] === 69 && b[this.i + 1] === 73 && SPACE.has(b[this.i - 1]) && (this.i + 2 >= b.length || SPACE.has(b[this.i + 2]))) {
      const next = lat(b, this.i + 2, Math.min(b.length, this.i + 12)); if (/^[\x00\s\x20-\x7e]*$/.test(next)) break;
    }
    this.i += 2;
    return { op: "BI", args, raw: `BI${lat(b, start, this.i)}` };
  }
}

export function parse(bytes: Uint8Array): Op[] {
  const r = new Reader(bytes), ops: Op[] = []; let args: Token[] = [];
  for (;;) {
    const t = r.token(); if (!t) break;
    if (t.t !== "word") { args.push(t); continue; }
    if (!t.v) continue;
    if (t.v === "true" || t.v === "false" || t.v === "null") { args.push(t); continue; }
    if (t.v === "BI") { ops.push(r.inline()); args = []; continue; }
    ops.push({ op: t.v, args, raw: args.length ? `${args.map((a) => a.raw).join(" ")} ${t.v}` : t.v }); args = [];
  }
  return ops;
}
export function bytesOf(lines: string[]): Uint8Array {
  const s = lines.join("\n"), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out;
}
export const num = (t: Token | undefined) => (t?.t === "num" ? t.v : 0);
export const hex = (b: Uint8Array) => `<${[...b].map((x) => x.toString(16).padStart(2, "0")).join("")}>`;

/** One TJ can jump from one table column to the next. Cut it at the jumps, so each part can have its own tag. It draws the same. */
export function splitJumps(ops: Op[], limit = 900): Op[] {
  return ops.flatMap((o) => {
    if (o.op === "'") return [{ op: "T*", args: [], raw: "T*" }, { op: "Tj", args: o.args, raw: `${o.args[0]?.raw ?? "()"} Tj` }];
    if (o.op === '"') return [{ op: "Tw", args: [o.args[0]], raw: `${o.args[0]?.raw} Tw` }, { op: "Tc", args: [o.args[1]], raw: `${o.args[1]?.raw} Tc` }, { op: "T*", args: [], raw: "T*" }, { op: "Tj", args: [o.args[2]], raw: `${o.args[2]?.raw ?? "()"} Tj` }];
    const a = o.args[0]; if (o.op !== "TJ" || a?.t !== "arr" || !a.v.some((x) => x.t === "num" && x.v < -limit)) return [o];
    const parts: Token[][] = [[]];
    for (const x of a.v) { if (x.t === "num" && x.v < -limit && parts.at(-1)!.length) { parts.at(-1)!.push(x); parts.push([]); } else parts.at(-1)!.push(x); }
    return parts.filter((p) => p.length).map((p) => { const raw = `[${p.map((x) => x.raw).join(" ")}]`; return { op: "TJ", args: [{ t: "arr" as const, v: p, raw }], raw: `${raw} TJ` }; });
  });
}

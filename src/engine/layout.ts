import type { Kind } from "./kinds.ts";
import type { Box, PageRead, Piece, Spot } from "./page.ts";

export { kinds, type Kind } from "./kinds.ts";
/** What belongs to a block: a piece of the page by number, or a form field as minus its number, minus one. */
export type Item = number;
export type Cell = { items: Item[]; head: boolean; across: number; down: number };
export type ListItem = { label: Item[]; body: Item[]; depth: number };
export type Block = { id: string; page: number; kind: Kind; items: Item[]; box: [number, number, number, number]; text: string; alt?: string; list?: ListItem[]; rows?: Cell[][]; why?: string };
export type Layout = { pages: { width: number; height: number; blocks: Block[]; scan: boolean; trouble: string[] }[]; title: string; body: number };

export type Line = Box & { items: Item[]; base: number; size: number; bold: boolean; colour: string; text: string; pieces: Piece[]; spot?: Spot; /** The number of a small drawn shape that is its bullet. */ dot?: number };
type Chunk = Box & { lines: Line[]; block?: Omit<Block, "id" | "page"> };

/** A program that prints a web page often leaves its address as the title. */
export const isAddress = (t: string) => /^\s*(about|https?|ftp|file|data|blob|chrome(-extension)?|view-source):/i.test(t) || /^\s*www\.\S+\s*$/i.test(t) || /^\s*[^\s/]+\.[a-z]{2,}\/\S*\s*$/i.test(t);

export const union = (b: Box[]): Box => ({ x0: Math.min(...b.map((x) => x.x0)), y0: Math.min(...b.map((x) => x.y0)), x1: Math.max(...b.map((x) => x.x1)), y1: Math.max(...b.map((x) => x.y1)) });
const mid = (a: number, b: number) => (a + b) / 2;
const inside = (p: Box, b: Box, slack = 1) => mid(p.x0, p.x1) >= b.x0 - slack && mid(p.x0, p.x1) <= b.x1 + slack && mid(p.y0, p.y1) >= b.y0 - slack && mid(p.y0, p.y1) <= b.y1 + slack;
const area = (b: Box) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
export const four = (b: Box): Block["box"] => [b.x0, b.y0, b.x1, b.y1].map((x) => Math.round(x * 10) / 10) as Block["box"];
const median = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : 0);

/** The words of pieces in order, with a space where there is a gap. */
export function join(pieces: Piece[]): string {
  let s = "", last: Piece | null = null;
  for (const p of pieces) { if (last && s && !/\s$/.test(s) && !/^\s/.test(p.text) && (Math.abs(p.base - last.base) > 0.5 * Math.max(p.size, last.size) || p.x0 - last.x1 > 0.14 * p.size || p.x1 < last.x0)) s += " "; s += p.text; last = p; }
  return s.replace(/\s+/g, " ").trim();
}
export const BULLET = /^\s*([•●○◦▪▫■□❑❒❍◆◇❖➢➣►▶‣⁃∙·✓✔☐☑☒*]|[-–—](?=\s)|o(?=\s))\s*/u, NUMBER = /^\s*(\(?(?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,5})[.)]|\d{1,2}(?:\.\d{1,2}){1,3}\.?)(?=\s|$)/;

export function linesOf(pieces: Piece[]): Line[] {
  const text = pieces.filter((p) => p.kind === "text" && p.level && p.text), solid = text.filter((p) => p.text.trim()).sort((a, b) => a.base - b.base || a.x0 - b.x0), rows: Piece[][] = [];
  for (const p of solid) {
    // Same line: close baselines, or a small raised or lowered mark beside bigger text.
    const row = rows.slice(-6).reverse().find((r) => r.some((q) => { const d = Math.abs(q.base - p.base), big = Math.max(q.size, p.size), small = Math.min(q.size, p.size), over = Math.min(q.y1, p.y1) - Math.max(q.y0, p.y0); return d < 0.25 * small || (small < 0.8 * big && d < 0.55 * big && over > 0.4 * small && Math.min(Math.abs(p.x0 - q.x1), Math.abs(q.x0 - p.x1)) < big); }));
    if (row) row.push(p); else rows.push([p]);
  }
  const out: Line[] = [];
  for (const r of rows) {
    r.sort((a, b) => a.x0 - b.x0); let part: Piece[] = [];
    const flush = () => { if (!part.length) return; const main = part.reduce((a, b) => (b.text.length > a.text.length ? b : a)), chars = part.reduce((n, p) => n + p.text.length, 0); out.push({ ...union(part), items: part.map((p) => p.id), pieces: part, base: main.base, size: main.size, bold: part.filter((p) => p.bold).reduce((n, p) => n + p.text.length, 0) > 0.6 * chars, colour: main.colour, text: join(part) }); part = []; };
    for (const p of r) { if (part.length) { const right = Math.max(...part.map((q) => q.x1)), gap = p.x0 - right; if (gap > 1.3 * Math.max(p.size, part.at(-1)!.size) || (gap > 0.3 * p.size && BULLET.test(join(part)) && false)) flush(); } part.push(p); }
    flush();
  }
  for (const b of text.filter((p) => !p.text.trim())) { const l = out.find((q) => Math.abs(q.base - b.base) < 0.5 * q.size && b.x0 >= q.x0 - q.size && b.x0 <= q.x1 + q.size); if (l) { l.items.push(b.id); l.pieces.push(b); } }
  for (const l of out) { l.pieces.sort((a, b) => a.x0 - b.x0); l.items = l.pieces.map((p) => p.id); }
  return out;
}

const WHITE = /^(3:1 1 1|1:1|4:0 0 0 0)$/;
/** Browsers draw a bullet as a small shape, not as a letter. Marks the lines that have one.
 * One shape beside some words can be anything, so it counts only if a second one of the same size and colour stands under it. */
export function findDots(page: PageRead, lines: Line[]): Line[] {
  const found: { l: Line; s: Piece; big: number; gap: number }[] = [];
  for (const s of page.pieces) {
    if (s.kind !== "path" || s.artifact) continue; const w = s.x1 - s.x0, h = s.y1 - s.y0; if (w < 0.8 || h < 0.8 || w > 12 || w / h > 1.35 || h / w > 1.35) continue;
    const y = mid(s.y0, s.y1), row = lines.filter((l) => y > l.y0 && y < l.y1), l = row.filter((l) => l.x0 >= s.x1).sort((a, b) => a.x0 - b.x0)[0]; if (!l) continue;
    const big = w / l.size, gap = (l.x0 - s.x1) / l.size; if (big < 0.12 || big > 0.62 || gap < 0.15 || gap > 2.5) continue;
    // A white shape on white paper is there but nobody sees it.
    if (s.filled && WHITE.test(s.colour) && !WHITE.test(l.colour)) continue;
    // Words close before it mean it stands inside a sentence. A label of its own needs no second one.
    if (row.some((q) => q !== l && q.x1 <= s.x0 + 1 && s.x0 - q.x1 < 1.3 * l.size) || BULLET.test(`${l.text} `) || NUMBER.test(l.text)) continue;
    found.push({ l, s, big, gap });
  }
  const like = (a: (typeof found)[0], b: (typeof found)[0]) => a !== b && a.l !== b.l && Math.abs(a.big - b.big) < 0.05 && Math.abs(a.gap - b.gap) < 0.12 && Math.abs(a.l.size - b.l.size) < 0.6 && (a.s.colour === b.s.colour || !a.s.filled || !b.s.filled);
  const sure = new Set(found.filter((a) => found.some((b) => like(a, b) && Math.abs(a.s.x0 - b.s.x0) < 1)));
  // A single item under another item has nothing below it in its own column.
  for (const a of found) if (!sure.has(a) && [...sure].some((b) => like(a, b) && Math.abs(a.l.base - b.l.base) < 2.2 * a.l.size && Math.abs(a.s.x0 - b.s.x0) < 5 * a.l.size)) sure.add(a);
  for (const a of sure) a.l.dot = a.s.id;
  return lines;
}

const tableBlock = (rows: { cells: { lines: Line[]; across: number; down: number }[] }[], why: string, box: Box, headRows?: number): Chunk => {
  const first = rows[0]?.cells ?? [], boldFirst = first.length > 0 && first.filter((c) => c.lines.length).every((c) => c.lines.every((l) => l.bold)), heads = headRows ?? 1;
  const numbers = (t: string) => /^[\s$€£()%.,\d-]+$/.test(t) && /\d/.test(t), sideways = rows.slice(heads).every((r) => { const c = r.cells[0]; return !c?.lines.length || !numbers(c.lines.map((l) => l.text).join(" ")); });
  const out: Cell[][] = rows.map((r, i) => r.cells.map((c, j) => ({ items: c.lines.flatMap((l) => l.items), head: i < heads || (j === 0 && sideways && rows.length > 2 && r.cells.length > 1 && !boldFirst && c.lines.every((l) => l.bold) && c.lines.length > 0), across: c.across, down: c.down })));
  const lines = rows.flatMap((r) => r.cells.flatMap((c) => c.lines));
  return { ...box, lines, block: { kind: "Table", items: lines.flatMap((l) => l.items), box: four(box), text: rows.map((r) => r.cells.map((c) => c.lines.map((l) => l.text).join(" ")).join(" | ")).join("\n"), rows: out, why } };
};

/** Tables drawn with lines or boxes. */
function ruled(page: PageRead, lines: Line[]): { tables: Chunk[]; used: Set<number> } {
  const H: Box[] = [], V: Box[] = [], used = new Set<number>(), tables: Chunk[] = [];
  for (const p of page.pieces) if (p.kind === "path") for (const r of p.rules) {
    const w = r.x1 - r.x0, h = r.y1 - r.y0; if (w > page.width * 0.98 && h > page.height * 0.9) continue;
    if (h <= 3 && w > 6) H.push(r); else if (w <= 3 && h > 5) V.push(r); else if (w > 12 && h > 6) { H.push({ ...r, y1: r.y0 }, { ...r, y0: r.y1 }); V.push({ ...r, x1: r.x0 }, { ...r, x0: r.x1 }); }
  }
  if (H.length < 2 || V.length < 2 || H.length + V.length > 6000) return { tables, used };
  // Join lines that touch into separate grids.
  const all = [...H.map((b) => ({ b, h: true })), ...V.map((b) => ({ b, h: false }))], group = all.map((_, i) => i), find = (i: number): number => { while (group[i] !== i) { group[i] = group[group[i]]; i = group[i]; } return i; };
  for (let i = 0; i < H.length; i++) for (let j = H.length; j < all.length; j++) { const h = all[i].b, v = all[j].b; if (v.x0 >= h.x0 - 3 && v.x1 <= h.x1 + 3 && h.y0 >= v.y0 - 3 && h.y1 <= v.y1 + 3) group[find(i)] = find(j); }
  const sets = new Map<number, typeof all>(); all.forEach((x, i) => { const g = find(i); sets.set(g, [...(sets.get(g) ?? []), x]); });
  const near = (v: number[]) => { const s = [...v].sort((a, b) => a - b), o: number[] = []; for (const x of s) if (!o.length || x - o.at(-1)! > 4) o.push(x); return o; };
  for (const set of sets.values()) {
    const xs = near(set.filter((s) => !s.h).map((s) => mid(s.b.x0, s.b.x1))), ys = near(set.filter((s) => s.h).map((s) => mid(s.b.y0, s.b.y1)));
    // Many tables have no line down the left or right side. The ends of the level lines say where it is.
    const level = set.filter((s) => s.h).map((s) => s.b), leftEnd = level.filter((b) => b.x0 < xs[0] - 12), rightEnd = level.filter((b) => b.x1 > xs.at(-1)! + 12);
    if (leftEnd.length >= 3) xs.unshift(median(leftEnd.map((b) => b.x0))); if (rightEnd.length >= 3) xs.push(median(rightEnd.map((b) => b.x1)));
    if (xs.length < 3 || ys.length < 3) continue;
    const box: Box = { x0: xs[0], x1: xs.at(-1)!, y0: ys[0], y1: ys.at(-1)! }, inner = lines.filter((l) => inside(l, box, 0) && !used.has(l.items[0]));
    if (inner.length < 4) continue;
    const vs = set.filter((s) => !s.h).map((s) => s.b), hs = set.filter((s) => s.h).map((s) => s.b);
    const wallX = (c: number, r: number) => { const y = mid(ys[r], ys[r + 1]); return vs.some((v) => Math.abs(mid(v.x0, v.x1) - xs[c]) <= 4 && v.y0 <= y && v.y1 >= y); }, wallY = (r: number, c: number) => { const x = mid(xs[c], xs[c + 1]); return hs.some((h) => Math.abs(mid(h.y0, h.y1) - ys[r]) <= 4 && h.x0 <= x && h.x1 >= x); };
    const nr = ys.length - 1, nc = xs.length - 1, owner: (string | null)[][] = Array.from({ length: nr }, () => Array(nc).fill(null)), cells = new Map<string, { r: number; c: number; across: number; down: number; lines: Line[] }>();
    if (nr * nc > 5000) continue;
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      if (owner[r][c]) continue; let across = 1, down = 1; while (c + across < nc && !owner[r][c + across] && !wallX(c + across, r)) across++; while (r + down < nr && !wallY(r + down, c) && Array.from({ length: across }, (_, k) => !owner[r + down][c + k] && (k === 0 || !wallX(c + k, r + down))).every(Boolean)) down++;
      const k = `${r},${c}`; for (let a = 0; a < down; a++) for (let b = 0; b < across; b++) owner[r + a][c + b] = k; cells.set(k, { r, c, across, down, lines: [] });
    }
    // A line that crosses a wall is cut at the wall.
    for (const l of inner) for (const part of cutAt(l, xs)) { const c = xs.findIndex((x, i) => i < nc && mid(part.x0, part.x1) >= x && mid(part.x0, part.x1) < xs[i + 1]), r = ys.findIndex((y, i) => i < nr && mid(part.y0, part.y1) >= y && mid(part.y0, part.y1) < ys[i + 1]); if (c >= 0 && r >= 0) cells.get(owner[r][c]!)!.lines.push(part); }
    const full = [...cells.values()].filter((c) => c.lines.length), spots = page.spots.filter((s) => s.kind === "field" && inside(s, box, 0)).length;
    // A box round some text is not a table. A form full of fields reads better as text with fields.
    const keepR = Array.from({ length: nr }, (_, r) => full.some((c) => c.r === r)), keepC = Array.from({ length: nc }, (_, k) => full.some((c) => c.c === k)), R = keepR.filter(Boolean).length, C = keepC.filter(Boolean).length;
    if (R < 2 || C < 2 || full.length < 4 || full.length < 0.3 * R * C || spots > 0.25 * full.length) continue;
    if (median(full.map((c) => c.lines.map((l) => l.text).join(" ").length)) > 260) continue;
    const rows = Array.from({ length: nr }, (_, r) => ({ r, cells: [...cells.values()].filter((c) => c.r === r).sort((a, b) => a.c - b.c) })).filter((x) => x.cells.length && (keepR[x.r] || x.cells.some((c) => c.lines.length)));
    const count = (from: number, n: number, keep: boolean[]) => Math.max(1, keep.slice(from, from + n).filter(Boolean).length);
    const clean = rows.map((x) => ({ cells: x.cells.filter((c) => c.lines.length || keepC.slice(c.c, c.c + c.across).some(Boolean)).map((c) => ({ lines: c.lines.sort((a, b) => a.base - b.base || a.x0 - b.x0), across: count(c.c, c.across, keepC), down: count(c.r, c.down, keepR) })) }));
    for (const l of inner) l.items.forEach((i) => used.add(i));
    const heads = clean[0].cells.some((c) => c.across > 1) && clean.length > 3 && clean[0].cells.length > 1 ? 2 : 1;
    tables.push(tableBlock(clean, "drawn as a grid", union([box, ...inner]), heads));
  }
  return { tables, used };
}
function cutAt(l: Line, xs: number[]): Line[] {
  const walls = xs.filter((x) => x > l.x0 + 2 && x < l.x1 - 2); if (!walls.length || l.pieces.length < 2) return [l];
  const sets = new Map<number, Piece[]>(); for (const p of l.pieces) { const k = walls.filter((w) => w <= mid(p.x0, p.x1)).length; sets.set(k, [...(sets.get(k) ?? []), p]); }
  return [...sets.values()].map((ps) => ({ ...l, ...union(ps), pieces: ps, items: ps.map((p) => p.id), text: join(ps) }));
}

/** Two columns of an index or a list of names: many rows, words on both sides, and lines that hang under each other. */
const flowing = (rows: Line[][]) => { const two = rows.filter((r) => r.length === 2), num = (l: Line) => /^[\s$()%.,\d/-]+$/.test(l.text), hang = (k: number) => new Set(two.map((r) => Math.round((k ? r.at(-1)! : r[0]).x0 / 3))).size > 1; return two.length > 6 && two.filter((r) => num(r[0]) || num(r.at(-1)!)).length < 0.2 * two.length && hang(0) && hang(1); };

/** Said of a table that may as well be columns of text. It gets no heading cells, so the check stops at it and a person decides. */
export const DOUBT = "lined up, but it could also be columns of text. If it is a table, set its headings. If it is text, change it to text, and each column becomes a part";
const SMALL = /(^|\s)(a|an|the|and|or|of|at|to|in|on|for|from|by|with|your|our|their|is|are|until|than|that)$/i, ENDS = /[.!?:;]["')”’]?$/, UNITS = /\b(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|january|february|march|april|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|am|pm|noon|midnight|to|and|from|each|per|hours?|days?|years?|acres|miles|feet|ft|lbs?|n\/?a)\b|[ap]\.m\./gi;
/** A number, price, date, time or telephone number, and no more words than those need. */
const value = (t: string) => /\d/.test(t) && t.replace(UNITS, "").replace(/[^\p{L}]/gu, "").length < 3;
/** Words side by side at the same height are a table or columns of text. In text, a sentence goes on in the line below, on every side. */
function kindOfSide(block: Line[][], cols: number, at: (l: Line) => number, edges: number): { is: "table" | "text" | "either"; last: number } {
  const grid = block.map((r) => { const row: (Line | null)[] = Array(cols).fill(null); for (const l of r) row[at(l)] ??= l; return row; }), full = (r: (Line | null)[]): r is Line[] => r.every((l) => l !== null), rest = grid.slice(1).flat().filter((l) => l !== null), first = grid[0];
  const bold = full(first) && first.every((l) => l.bold) && rest.filter((l) => l.bold).length < 0.3 * rest.length, big = full(first) && first.every((l) => l.size > 1.14 * median(rest.map((x) => x.size))), body = bold || big ? grid.slice(1) : grid; let last = 0;
  const sides = Array.from({ length: cols }, (_, k) => {
    const cells = body.flatMap((r, y) => (r[k] ? [{ l: r[k]!, y }] : [])), caps = cells.some((c) => /^[^\p{L}\d]*\p{Lu}/u.test(c.l.text)), starts = new Set<number>(); let on = 0;
    cells.forEach(({ l, y }, i) => { const up = cells[i - 1]?.l, goes = up && l.base - up.base < 2 * l.size && !ENDS.test(up.text) && ((caps && /^\p{Ll}/u.test(l.text)) || SMALL.test(up.text) || /,$/.test(up.text)); if (goes) { on++; last = Math.max(last, y + grid.length - body.length); } else starts.add(y); });
    return { n: cells.length, on, starts, values: cells.filter((c) => value(c.l.text)).length, ends: cells.some((c) => ENDS.test(c.l.text)) };
  });
  const prose = sides.every((s) => s.on >= 2 && s.on >= 0.3 * (s.n - 1)) && sides.some((s) => s.ends), values = sides.some((s) => s.n > 0 && s.values >= 0.5 * s.n), digits = body.flat().filter((l) => l && /\d/.test(l.text)).length;
  if (edges > 1) return { is: "table", last };
  if (prose) { const [a, ...b] = sides, level = a.starts.size > 2 && b.every((s) => s.starts.size === a.starts.size && [...s.starts].every((y) => a.starts.has(y))); return { is: level && (bold || big || !sides.every((s) => s.ends)) ? "either" : "text", last }; }
  if (values || digits > 0.25 * body.flat().filter((l) => l).length) return { is: "table", last };
  // An answer that runs on beside an empty place belongs to the label above that place.
  const beside = body.filter((r, y) => y > 0 && y < body.length - 1 && r[0] === null && r.slice(1).some((l, k) => l && !sides[k + 1].starts.has(y))).length;
  if (big) return { is: "text", last: grid.length - 1 };
  return { is: bold || edges || beside > 1 || body.every((r) => !r[0] || r[0].bold || /:$/.test(r[0].text)) ? "table" : "either", last };
}
/** Tables that are only lined up, with no box drawn round each cell. */
function aligned(lines: Line[], width: number, page: PageRead): Chunk[] {
  const level = page.pieces.flatMap((p) => (p.kind === "path" ? p.rules.filter((r) => r.x1 - r.x0 > 40 && r.y1 - r.y0 < 0.5 * page.height) : []));
  const sorted = [...lines].sort((a, b) => a.base - b.base || a.x0 - b.x0), rows: Line[][] = [];
  for (const l of sorted) { const r = rows.at(-1); if (r && Math.abs(r[0].base - l.base) < 0.35 * Math.min(l.size, r[0].size)) r.push(l); else rows.push([l]); }
  for (const r of rows) r.sort((a, b) => a.x0 - b.x0);
  const out: Chunk[] = [];
  const gutters = (rs: Line[][]) => { const iv = rs.flat().map((l) => [l.x0, l.x1]).sort((a, b) => a[0] - b[0]), g: [number, number][] = []; let end = iv[0]?.[1] ?? 0; for (const [a, b] of iv) { if (a - end > 5) g.push([end, a]); end = Math.max(end, b); } return g; };
  for (let i = 0; i < rows.length;) {
    if (rows[i].length < 2) { i++; continue; }
    let j = i + 1, g = gutters(rows.slice(i, j)), best = j;
    while (j < rows.length) {
      const pitch = rows[j][0].base - rows[j - 1][0].base, size = rows[j - 1][0].size; if (pitch > 3.2 * size) break;
      const next = gutters(rows.slice(i, j + 1)); if (next.length < 1 || (next.length < g.length && next.length < 2 && g.length > 2)) break;
      if (rows[j].length === 1) { const l = rows[j][0]; if (l.x1 - l.x0 > 0.55 * width || (BULLET.test(l.text) && l.x0 <= rows[i][0].x0 + 2)) break; } else best = j + 1;
      g = next; j++;
    }
    const block = rows.slice(i, best), cols = gutters(block), many = block.filter((r) => r.length >= 2).length, cells = block.flat(), short = cells.filter((l) => l.text.length < 28).length / cells.length, digits = cells.filter((l) => /^[\s$()%.,\d/-]+$/.test(l.text)).length / cells.length;
    const labels = block.filter((r) => BULLET.test(`${r[0].text} `) || (NUMBER.test(r[0].text) && r[0].text.length < 6)).length;
    // Two columns of running text are not a table, nor are bullets with their text.
    if (many < 3 || cols.length < 1 || labels > 0.5 * many || (cols.length === 1 && (short < 0.6 || many < 4) && digits < 0.3) || (cols.length > 1 && short < 0.55) || (cols.length === 1 && flowing(block))) { i++; continue; }
    const cuts = cols.map(([a, b]) => mid(a, b)), at = (l: Line) => cuts.filter((c) => c < mid(l.x0, l.x1)).length;
    // Lines drawn from one side to the other, or the edges of shaded rows, hold the sides together.
    const box = union(cells), edges = new Set(level.filter((r) => r.x0 < cols[0][0] && r.x1 > cols[0][1]).flatMap((r) => [r.y0, r.y1]).filter((y) => y > box.y0 + 2 && y < box.y1 - 2).map((y) => Math.round(y / 4))).size, side = kindOfSide(block, cuts.length + 1, at, edges);
    if (side.is === "text") { i += side.last + 1; continue; }
    const made: { cells: { lines: Line[]; across: number; down: number }[] }[] = [];
    for (const r of block) {
      const alone = r.length === 1 && made.length > 0 && at(r[0]) > 0 && made.at(-1)!.cells[at(r[0])].lines.length > 0 && r[0].base - Math.max(...made.at(-1)!.cells.flatMap((c) => c.lines.map((l) => l.base))) < 1.35 * r[0].size;
      if (!alone) made.push({ cells: Array.from({ length: cuts.length + 1 }, () => ({ lines: [], across: 1, down: 1 })) });
      for (const l of r) made.at(-1)!.cells[at(l)].lines.push(l);
    }
    if (made.length < 3) { i++; continue; }
    out.push(side.is === "either" ? tableBlock(made, DOUBT, box, 0) : tableBlock(made, "lined up in columns", box)); i = best;
  }
  return out;
}

/** Reading order: cut the page into columns and rows of space, again and again. */
function order(chunks: Chunk[], depth = 0): Chunk[][] {
  if (chunks.length < 2 || depth > 40) return chunks.length ? [chunks] : [];
  const size = median(chunks.flatMap((c) => c.lines.map((l) => l.size))) || 10;
  const gaps = (lo: (c: Chunk) => number, hi: (c: Chunk) => number) => { const s = [...chunks].sort((a, b) => lo(a) - lo(b)), g: { at: number; wide: number }[] = []; let end = hi(s[0]); for (const c of s) { if (lo(c) - end > 0.5) g.push({ at: mid(end, lo(c)), wide: lo(c) - end }); end = Math.max(end, hi(c)); } return g; };
  const vs = gaps((c) => c.x0, (c) => c.x1).filter((g) => g.wide > 0.9 * size), rows = new Set(chunks.map((c) => Math.round(c.y0 / (0.6 * size)))).size;
  const v = vs.sort((a, b) => b.wide - a.wide).find((g) => { const l = chunks.filter((c) => c.x1 <= g.at), r = chunks.filter((c) => c.x0 >= g.at), yl = union(l), yr = union(r), over = Math.min(yl.y1, yr.y1) - Math.max(yl.y0, yr.y0); return rows > 2 && over > 1.5 * size && (l.reduce((n, c) => n + c.lines.length, 0) > 1 || l.some((c) => c.block)) && r.length > 0 && !l.every((c) => c.lines.length === 1 && c.lines[0].text.length < 5); });
  const hs = gaps((c) => c.y0, (c) => c.y1), top = hs.sort((a, b) => b.wide - a.wide)[0];
  if (v && (!top || top.wide < 1.6 * size || depth % 2 === 1 || tall(chunks, v.at))) return [...order(chunks.filter((c) => mid(c.x0, c.x1) < v.at), depth + 1), ...order(chunks.filter((c) => mid(c.x0, c.x1) >= v.at), depth + 1)];
  if (top && top.wide > 0.15 * size) return [...order(chunks.filter((c) => mid(c.y0, c.y1) < top.at), depth + 1), ...order(chunks.filter((c) => mid(c.y0, c.y1) >= top.at), depth + 1)];
  if (v) return [...order(chunks.filter((c) => mid(c.x0, c.x1) < v.at), depth + 1), ...order(chunks.filter((c) => mid(c.x0, c.x1) >= v.at), depth + 1)];
  return [[...chunks].sort((a, b) => (Math.abs(a.y0 - b.y0) < 0.5 * size ? a.x0 - b.x0 : a.y0 - b.y0))];
}
/** Both sides run on past the gap, as columns of text do. */
const tall = (chunks: Chunk[], x: number) => { const l = union(chunks.filter((c) => c.x1 <= x)), r = union(chunks.filter((c) => c.x0 >= x)); return Math.min(l.y1, r.y1) - Math.max(l.y0, r.y0) > 0.6 * Math.min(l.y1 - l.y0, r.y1 - r.y0) && Math.min(l.y1 - l.y0, r.y1 - r.y0) > 60; };

type Draft = Omit<Block, "id" | "page"> & { lines: Line[]; above: number };
/** Lines that follow each other become paragraphs and lists. */
function paragraphs(groups: Chunk[][]): Draft[] {
  const out: Draft[] = []; let run: Line[] = [], prev: Line | null = null, pitch = 0, right = 0;
  const flush = () => { if (!run.length) return; const b = union(run); out.push({ kind: "P", items: run.flatMap((l) => l.items), box: four(b), text: words(run), lines: run, above: 0 }); run = []; };
  const flat = groups.map((g) => { const lines = g.flatMap((c) => (c.block ? [] : c.lines)); return { g, right: Math.max(0, ...lines.map((l) => l.x1)), left: Math.min(9999, ...lines.map((l) => l.x0)) }; });
  let lastRegion = { left: 0, right: 0 };
  for (const { g, right: r, left } of flat) for (const c of g) {
    if (c.block) { flush(); prev = null; out.push({ ...c.block, lines: c.lines, above: 0 }); continue; }
    for (const l of c.lines) {
      right = Math.abs(lastRegion.left - left) < 3 ? Math.max(r, lastRegion.right) : r;
      let split = !prev || !run.length;
      if (prev && run.length) {
        const gap = l.base - prev.base, same = Math.abs(l.size - prev.size) < 0.08 * prev.size + 0.05, sameLine = Math.abs(gap) < 0.4 * l.size, usual = pitch || 1.25 * l.size, labelled = l.dot !== undefined || BULLET.test(`${l.text} `) || NUMBER.test(l.text);
        const runsOn = prev.x1 > right - 0.12 * (right - left) && !/[.:?!)]$/.test(prev.text) && gap > 0 && gap < 1.5 * l.size && Math.abs(l.size - prev.size) < 0.15 * prev.size && !labelled && prev.x1 - prev.x0 > 150 && Math.abs(l.x0 - run[0].x0) < 3 && (l.bold === prev.bold || /^[a-z]/.test(l.text));
        // Words read from a scan: the places are a little off, so a sentence that is not finished goes on.
        const unfinished = l.pieces[0].hidden && prev.pieces[0].hidden && same && !labelled && gap > 0 && gap < 2.1 * l.size && /^\p{Ll}/u.test(l.text) && !/[.:?!]["')”’]?$/.test(prev.text) && Math.abs(l.x0 - prev.x0) < 0.6 * l.size;
        split = runsOn || unfinished ? false : sameLine ? !(labelOnly(run) || l.x0 - prev.x1 < 4 * l.size) : !same || gap <= 0 || gap > 1.32 * Math.max(usual, 1.08 * l.size) || gap > 2.1 * l.size || labelled || (startsBold(l) !== endsBold(prev) && (endsBold(prev) ? run.every((x) => x.bold) : true) && (prev.x1 < right - 0.12 * (right - left) || l.x0 < prev.x0 - 2 || prev.bold))
          || (prev.x1 < right - 0.25 * (right - left) && /[.:?!]$/.test(prev.text) && right - left > 120) || (l.colour !== prev.colour && l.bold !== prev.bold && startsBold(l) !== endsBold(prev)) || (Math.abs(l.x0 - prev.x0) > 40 && Math.abs(mid(l.x0, l.x1) - mid(prev.x0, prev.x1)) > 12 && !(BULLET.test(run[0].text) || NUMBER.test(run[0].text)) && run.length > 1 && l.x0 > prev.x0);
        if (!split && !sameLine && gap > 0) pitch = pitch ? Math.min(pitch, gap) : gap;
      }
      if (split) { flush(); pitch = 0; }
      run.push(l); prev = l;
    }
    lastRegion = { left, right: Math.max(r, right) };
  }
  flush();
  for (let i = 1; i < out.length; i++) { const d = out[i].box[1] - out[i - 1].box[3]; out[i].above = d >= 0 && out[i].box[0] < out[i - 1].box[2] && out[i].box[2] > out[i - 1].box[0] ? d : 99; }
  if (out[0]) out[0].above = 99;
  return out;
}
const real = (l: Line) => l.pieces.filter((p) => p.text.trim()), startsBold = (l: Line) => real(l)[0]?.bold ?? l.bold, endsBold = (l: Line) => real(l).at(-1)?.bold ?? l.bold;
const labelOnly = (run: Line[]) => run.length === 1 && (/^\s*[•●○◦▪▫■□❑❒❍◆◇❖➢➣►▶‣⁃∙·✓✔☐☑☒*–—-]\s*$/u.test(run[0].text) || /^\s*o\s*$/.test(run[0].text) || (NUMBER.test(run[0].text) && run[0].text.length < 7));
export function words(lines: Line[]) { let s = ""; for (const l of lines) s = !s ? l.text : /[a-z]-$/.test(s) && /^[a-z]/.test(l.text) ? s.slice(0, -1) + l.text : `${s} ${l.text}`; return s.replace(/\s+/g, " ").trim(); }

const roman = (s: string) => { const v: Record<string, number> = { i: 1, v: 5, x: 10 }; let n = 0; const t = s.toLowerCase(); for (let k = 0; k < t.length; k++) n += (v[t[k]] ?? 0) < (v[t[k + 1]] ?? 0) ? -v[t[k]] : v[t[k]] ?? 0; return n; };
const counter = (t: string) => { const m = NUMBER.exec(t)?.[1].replace(/[().]/g, " ").trim(); if (!m) return null; if (/^\d+$/.test(m)) return { style: "1", n: [+m] }; if (/^[a-zA-Z]$/.test(m)) return { style: /[a-z]/.test(m) ? "a" : "A", n: [m.toLowerCase().charCodeAt(0) - 96, /[ivx]/i.test(m) ? roman(m) : -1] }; if (/^[ivx]+$/i.test(m)) return { style: "i", n: [roman(m)] }; return null; };
/** Paragraphs that start with a bullet, or count up, are lists. */
function lists(drafts: Draft[]): Draft[] {
  const out: Draft[] = [];
  const label = (d: Draft) => (d.kind !== "P" ? null : d.lines[0]?.dot !== undefined || BULLET.test(`${d.text} `) ? "bullet" : counter(d.text) ? "number" : null);
  for (let i = 0; i < drafts.length;) {
    const what = label(drafts[i]); if (!what) { out.push(drafts[i++]); continue; }
    const items: Draft[] = [drafts[i]]; let j = i + 1;
    for (; j < drafts.length; j++) {
      const d = drafts[j], w = label(d), first = items[0];
      if (d.kind !== "P") break;
      if (w === "bullet") { if (what !== "bullet" && d.box[0] <= first.box[0] + 2) break; items.push(d); continue; }
      if (w === "number") {
        const c = counter(d.text)!, before = items.filter((x) => Math.abs(x.box[0] - d.box[0]) < 14).map((x) => counter(x.text)).filter((x) => x).at(-1);
        if (before && c.n.some((n) => before.n.some((b) => n === b + 1))) { items.push(d); continue; }
        if (c.n.includes(1) && d.box[0] > first.box[0] + 6) { items.push(d); continue; } break;
      }
      // A second paragraph of the same item sits under its text, not under the label.
      const over = items.at(-1)!, drawn = over.lines[0].dot !== undefined;
      if ((drawn ? Math.abs(d.lines[0].x0 - over.lines[0].x0) < 3 : d.box[0] > first.box[0] + 8) && d.above < 14 && !d.lines.every((l) => l.bold) && Math.abs(d.lines[0].size - first.lines[0].size) < 0.6) { const under = items.at(-1)!; under.lines = [...under.lines, ...d.lines]; under.items = [...under.items, ...d.items]; under.text = `${under.text} ${d.text}`; under.box = four(union([under, d].map((x) => ({ x0: x.box[0], y0: x.box[1], x1: x.box[2], y1: x.box[3] })))); continue; }
      break;
    }
    if (what === "number" && (items.length < 2 || items.every((d) => d.lines.every((l) => l.bold)))) { out.push(drafts[i++]); continue; }
    const lefts = [...new Set(items.map((d) => Math.round(d.box[0] / 8)))].sort((a, b) => a - b), list: ListItem[] = items.map((d) => {
      const p = d.lines[0].pieces, cut: Item[] = [], want = d.lines[0].dot !== undefined ? 0 : (BULLET.exec(`${d.text} `)?.[1] ?? NUMBER.exec(d.text)?.[1] ?? "").length; let got = "";
      for (const x of p) { if (got.replace(/\s/g, "").length >= want) break; if ((got + x.text).replace(/\s/g, "").length > want + 0 && got === "" && x.text.trim().length > want) break; got += x.text; cut.push(x.id); }
      return { label: cut, body: d.items.filter((k) => !cut.includes(k)), depth: Math.max(0, lefts.indexOf(Math.round(d.box[0] / 8))) };
    });
    for (let k = 0, last = -1; k < list.length; k++) { list[k].depth = Math.min(list[k].depth, last + 1); last = list[k].depth; }
    const box = union(items.map((d) => ({ x0: d.box[0], y0: d.box[1], x1: d.box[2], y1: d.box[3] })));
    out.push({ kind: "List", items: items.flatMap((d) => d.items), box: four(box), text: items.map((d) => d.text).join("\n"), lines: items.flatMap((d) => d.lines), above: items[0].above, list }); i = j;
  }
  return out;
}

/** Numbers that go up with the page are page numbers. Other numbers are part of the words. */
const hash = (t: string, page: number) => t.replace(/\d+/g, (n) => (+n > 0 && +n < 2000 ? `#${+n - page}` : n)).replace(/\s+/g, " ").trim().toLowerCase();
/** The words a drawing holds, and whether shapes make up a drawing or just frame some text. */
function pictures(page: PageRead, lines: Line[], taken: Set<number>): { chunks: Chunk[]; used: Set<number>; scan: boolean } {
  const whole = page.width * page.height, used = new Set<number>(), chunks: Chunk[] = [], textChars = lines.reduce((n, l) => n + l.text.length, 0), hidden = lines.length > 0 && lines.every((l) => l.pieces.every((p) => p.hidden));
  const images = page.pieces.filter((p) => p.kind === "image" && p.x1 > 0 && p.y1 > 0 && p.x0 < page.width && p.y0 < page.height), covered = images.reduce((n, p) => n + Math.min(area(p), whole), 0) / whole;
  const scan = covered > 0.6 && textChars < 30;
  const boxes: { box: Box; items: number[]; image: boolean }[] = [];
  if (!scan && !(hidden && covered > 0.5)) for (const p of images) { if (area(p) > 0.8 * whole || p.x1 - p.x0 < 14 || p.y1 - p.y0 < 14 || (p.x1 - p.x0) / (p.y1 - p.y0) > 25 || (p.y1 - p.y0) / (p.x1 - p.x0) > 25) continue; boxes.push({ box: p, items: [p.id], image: true }); }
  const dots = new Set(lines.map((l) => l.dot));
  const shapes = page.pieces.filter((p) => p.kind === "path" && !taken.has(p.id) && !dots.has(p.id) && area(p) < 0.6 * whole && (p.curves > 0 || p.rules.length < 3) && p.x1 > 0 && p.y1 > 0);
  if (shapes.length < 6000) {
    const groups: { box: Box; items: number[]; curves: number }[] = [];
    for (const s of shapes) { const near = groups.filter((g) => s.x0 < g.box.x1 + 6 && s.x1 > g.box.x0 - 6 && s.y0 < g.box.y1 + 6 && s.y1 > g.box.y0 - 6), g = { box: union([s, ...near.map((n) => n.box)]), items: [s.id, ...near.flatMap((n) => n.items)], curves: s.curves + near.reduce((n, x) => n + x.curves, 0) }; for (const n of near) groups.splice(groups.indexOf(n), 1); groups.push(g); }
    for (const g of groups) { const w = g.box.x1 - g.box.x0, h = g.box.y1 - g.box.y0; if (g.curves >= 10 && w > 18 && h > 18 && area(g.box) > 0.002 * whole && area(g.box) < 0.7 * whole) boxes.push({ box: g.box, items: g.items, image: false }); }
  }
  // Strips of one picture, and drawings that overlap, count once.
  for (let again = true; again;) { again = false; outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i].box, b = boxes[j].box; if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > -2) { boxes[i] = { box: union([a, b]), items: [...boxes[i].items, ...boxes[j].items], image: boxes[i].image || boxes[j].image }; boxes.splice(j, 1); again = true; break outer; } } }
  for (const b of boxes) {
    const within = lines.filter((l) => inside(l, b.box, 0) && !taken.has(l.items[0])), longest = Math.max(0, ...within.map((l) => l.text.length)), total = within.reduce((n, l) => n + l.text.length, 0);
    if (!b.image && page.spots.some((s) => s.kind === "field" && inside(s, b.box, 0))) continue;
    if (!b.image && (longest > 60 || total > 0.35 * area(b.box) / 40)) continue; // A frame round text.
    const words = longest > 60 ? [] : within; words.forEach((l) => l.items.forEach((i) => used.add(i))); b.items.forEach((i) => used.add(i));
    chunks.push({ ...b.box, lines: [], block: { kind: "Figure", items: [...b.items, ...words.flatMap((l) => l.items)], box: four(b.box), text: words.map((l) => l.text).join(" "), alt: "" } });
  }
  return { chunks, used, scan };
}

/** Reads every page and says what each part is. */
export function layOut(pages: PageRead[]): Layout {
  const sizes = new Map<number, number>(), info = pages.map((p) => { const lines = findDots(p, linesOf(p.pieces)); for (const l of lines) { const k = Math.round(l.size * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + l.text.length); } return { p, lines }; });
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  // Lines that come back at the same place on several pages are running heads and page numbers.
  const seen = new Map<string, number>(), edge = (l: Line, p: PageRead) => l.y1 < 0.11 * p.height || l.y0 > 0.9 * p.height, spot = (l: Line) => Math.round(l.base / 6), keys = (l: Line, p: PageRead) => [`${l.text.toLowerCase()}@${spot(l)}`, `${hash(l.text, p.index)}@${spot(l)}`];
  for (const { p, lines } of info) for (const k of new Set(lines.filter((l) => edge(l, p)).flatMap((l) => keys(l, p)))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const running = (l: Line, p: PageRead) => edge(l, p) && ((Math.max(...keys(l, p).map((k) => seen.get(k) ?? 0)) >= Math.max(2, Math.min(3, pages.length * 0.3))) || (/^(page\s*)?[-–]?\s*(\d{1,4}|[ivxl]{1,5})\s*[-–]?(\s*(of|\/)\s*\d+)?$/i.test(l.text) && (pages.length > 1 || /page|of/i.test(l.text))));

  const made = info.map(({ p, lines }) => {
    const skip = lines.filter((l) => running(l, p)), live = lines.filter((l) => !skip.includes(l)), grid = ruled(p, live), pics = pictures(p, live, grid.used);
    const loose = live.filter((l) => !grid.used.has(l.items[0]) && !pics.used.has(l.items[0]) && !grid.tables.some((t) => t.lines.includes(l))), lined = aligned(loose, p.width, p), inLined = new Set(lined.flatMap((t) => t.lines.flatMap((l) => l.items)));
    const fields = p.spots.filter((s) => s.kind === "field" && s.shown && s.x1 - s.x0 > 1 && s.y1 - s.y0 > 1), chunks: Chunk[] = [...grid.tables, ...lined, ...pics.chunks, ...loose.filter((l) => !inLined.has(l.items[0])).map((l) => ({ x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1, lines: [l] }))];
    const free: Spot[] = [];
    for (const f of fields) {
      const t = chunks.find((c) => c.block?.kind === "Table" && inside(f, c)); if (!t) { free.push(f); continue; }
      // A field inside a table belongs to the cell whose words are nearest on its row.
      const cells = t.block!.rows!.flat(), near = cells.map((c) => ({ c, b: c.items.filter((i) => i >= 0).map((i) => p.pieces[i]) })).filter((x) => x.b.length).map((x) => { const b = union(x.b), dy = Math.max(0, Math.max(b.y0, f.y0) - Math.min(b.y1, f.y1)), dx = Math.max(0, Math.max(b.x0, f.x0) - Math.min(b.x1, f.x1)); return { c: x.c, d: dy * 4 + dx }; }).sort((a, b) => a.d - b.d)[0]; near?.c.items.push(-f.id - 1); t.block!.items.push(-f.id - 1);
    }
    for (const f of free) chunks.push({ x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, lines: [], block: { kind: "Field", items: [-f.id - 1], box: four(f), text: labelFor(f, live), alt: f.tip || labelFor(f, live) } });
    const drafts = lists(paragraphs(order(chunks)));
    const odd = p.pieces.filter((q) => q.kind === "text" && !q.level && q.text.trim()); if (odd.length) { const b = union(odd); drafts.push({ kind: "P", items: odd.map((q) => q.id), box: four(b), text: join(odd), lines: [], above: 0 }); }
    if (skip.length) for (const l of skip) drafts.push({ kind: "Skip", items: l.items, box: four(l), text: l.text, lines: [l], above: 0, why: "comes back on other pages" });
    return { drafts, scan: pics.scan, p };
  });

  // Headings: short, set apart by size or weight, and followed by something.
  type Style = { size: number; bold: boolean; caps: boolean; colour: string }; const styles = new Map<string, Style & { n: number }>(), pick: { d: Draft; k: string }[] = [];
  // A style used for long text is a text style, whatever its size.
  const uses = new Map<string, { all: number; long: number }>(), styleOf = (l: Line) => `${Math.round(l.size * 2) / 2}|${l.bold}`; let every = 0; const again = new Map<string, number>();
  for (const { drafts } of made) for (const d of drafts) { if (d.kind === "P") again.set(d.text, (again.get(d.text) ?? 0) + 1); if (d.kind === "Skip") continue; for (const l of d.lines) { const u = uses.get(styleOf(l)) ?? { all: 0, long: 0 }; u.all += l.text.length; if (d.text.length > 150 && d.kind === "P") u.long += l.text.length; uses.set(styleOf(l), u); every += l.text.length; } }
  for (const { drafts } of made) drafts.forEach((d, i) => {
    if (d.kind !== "P" || !d.lines.length) return; const l = d.lines[0], t = d.text, size = Math.round(l.size * 2) / 2, bold = d.lines.every((x) => x.bold), letters = t.replace(/[^A-Za-zÀ-ÿ]/g, ""), caps = letters.length > 3 && letters === letters.toUpperCase();
    const use = uses.get(styleOf(l))!, prose = use.long > 0.3 * use.all && use.all > 200, near = drafts.slice(Math.max(0, i - 1), i + 2).some((x) => x.kind === "Field");
    if (letters.length < (size >= body * 1.2 && bold ? 1 : 3) || (/[a-z][.]$/.test(t) && t.split(" ").length > 3) || prose || t.length > 240 || d.lines.length > 5 || /[a-z)][.] [A-Z][a-z]*( [a-z]+)*$/.test(t) || /[;,]$/.test(t) || (/[.]$/.test(t) && !/^\d/.test(t) && t.split(" ").length > 6) || /^(figure|table|note|source|exhibit)\b[\s\d.:]*$/i.test(t)) return;
    const next = drafts.slice(i + 1).find((x) => x.kind !== "Skip" && x.kind !== "Field"), nextLine = next?.lines[0], bigger = size >= body * 1.14, plainNext = !nextLine || !nextLine.bold || nextLine.size < l.size - 0.4 || next!.kind !== "P";
    if (!bold && (size < body * 1.3 || use.all > 0.12 * every) && (near || /:$/.test(t) || use.all > 0.05 * every)) return;
    if ((again.get(t) ?? 0) > 3 && t.length < 14 && !bold) return;
    const opening = i === drafts.findIndex((x) => x.kind !== "Figure" && x.kind !== "Skip") && drafts === made[0].drafts && bold && size >= body * 0.9 && t.split(" ").length <= 40;
    const own = bold && !bigger && size >= body * (caps ? 0.85 : 0.95) && (d.above > 0.35 * l.size || caps) && plainNext && t.split(" ").length <= 16 && !/:\s*\S/.test(t.slice(0, -1)), shout = caps && !bold && size >= body * 0.98 && d.above > 0.7 * l.size && t.split(" ").length <= 12 && t.split(" ").length > 1 && plainNext && d.lines.length === 1;
    if (!(bigger && (next || i === 0)) && !own && !shout && !opening) return;
    const s: Style = { size, bold, caps: caps && size < body * 1.14, colour: l.colour }, k = `${s.size}|${s.bold}|${s.caps}`; const e = styles.get(k) ?? { ...s, n: 0 }; e.n++; styles.set(k, e); pick.push({ d, k });
  });
  const rank = new Map([...styles.entries()].sort((a, b) => b[1].size - a[1].size || +b[1].bold - +a[1].bold || +b[1].caps - +a[1].caps).map(([k], i) => [k, i]));
  // The title is the biggest heading at the start. What comes before it is not a heading.
  const start = pick.filter((x) => made[0]?.drafts.includes(x.d)), top = start.length ? start.reduce((a, b) => (rank.get(b.k)! < rank.get(a.k)! ? b : a)) : pick[0];
  const open: number[] = []; let begun = false;
  for (const x of pick) {
    if (x === top) { x.d.kind = "H1"; begun = true; continue; } if (!begun) continue;
    // A heading sits under the last one that looks more important.
    const r = rank.get(x.k)!; while (open.length && open.at(-1)! >= r) open.pop(); open.push(r); x.d.kind = `H${Math.min(6, open.length + 1)}` as Kind;
  }

  const title = [top, ...pick].find((x) => x && !isAddress(x.d.text))?.d.text ?? "";
  return { title: title.slice(0, 160), body, pages: made.map(({ drafts, scan, p }, page) => ({ width: p.width, height: p.height, scan, trouble: p.trouble, blocks: drafts.map(({ lines: _l, above: _a, ...b }, i) => ({ id: `${page + 1}-${i + 1}`, page, ...b })) })).map((q) => ({ ...q, blocks: besides(q.blocks) })) };
}

/** A field is read right after the words that name it, not after all the names in its column. */
function besides(blocks: Block[]): Block[] {
  let out = blocks;
  for (const f of blocks) {
    if (f.kind !== "Field" || !f.text) continue; const [x0, y0, , y1] = f.box, tall = Math.max(8, y1 - y0);
    const names = out.filter((b) => b.kind !== "Field" && b.kind !== "Skip" && !b.rows && !b.list && b.box[3] - b.box[1] < 2.2 * tall && b.text.replace(/\s+/g, " ").includes(f.text)).filter((b) => (b.box[2] <= x0 + 4 && Math.min(b.box[3], y1) - Math.max(b.box[1], y0) > 0.3 * Math.min(b.box[3] - b.box[1], tall)) || (b.box[3] <= y0 + 5 && y0 - b.box[3] < 16 && b.box[0] < f.box[2] && b.box[2] > x0)).sort((a, b) => b.box[2] - a.box[2]);
    if (!names[0]) continue; const left = out.filter((b) => b !== f); let at = left.indexOf(names[0]) + 1; while (left[at]?.kind === "Field" && left[at].text === f.text && left[at].box[0] < x0 && left[at].box[1] <= y0 + 2) at++; out = [...left.slice(0, at), f, ...left.slice(at)];
  }
  return out;
}

/** The words that go with a form field: to its left, above it, or to the right of a tick box. */
export function labelFor(f: Spot, lines: Line[]): string {
  const h = Math.max(8, f.y1 - f.y0), small = f.type === "check" || f.type === "radio";
  const side = (l: Line) => Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) > 0.4 * Math.min(l.y1 - l.y0, h), clean = (t: string) => t.replace(/[_.\s]{3,}/g, " ").replace(/\s+/g, " ").replace(/[:\s]+$/, "").trim().slice(0, 140);
  const right = lines.filter((l) => side(l) && l.x0 >= f.x1 - 3 && l.x0 - f.x1 < 40).sort((a, b) => a.x0 - b.x0)[0], left = lines.filter((l) => side(l) && l.x1 <= f.x0 + 4 && f.x0 - l.x1 < 160).sort((a, b) => b.x1 - a.x1)[0];
  const over = lines.filter((l) => l.y1 <= f.y0 + 5 && f.y0 - l.y1 < 16 && l.x0 < f.x1 && l.x1 > f.x0).sort((a, b) => b.y1 - a.y1 || Math.abs(a.x0 - f.x0) - Math.abs(b.x0 - f.x0))[0], within = lines.filter((l) => inside(l, f, 2) && l.y0 < f.y0 + 0.5 * h)[0];
  return clean((small ? right ?? left ?? over : within ?? left ?? over ?? right)?.text ?? "");
}

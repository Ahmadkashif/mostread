import { type Block, BULLET, type Cell, DOUBT, findDots, four, type Kind, type Line, linesOf, type ListItem, NUMBER, union, words } from "./layout.ts";
import type { PageRead } from "./page.ts";

/** What a person can change on a page. */
export type Edit =
  | { do: "kind"; id: string; kind: Kind } | { do: "alt"; id: string; alt: string } | { do: "move"; id: string; to: number }
  | { do: "split"; id: string; after: number } | { do: "join"; id: string } | { do: "heads"; id: string; rows: number; cols: number };
export class CantEdit extends Error {}

/** The lines of a block, as a person sees them. Used to choose where to split. */
export const linesIn = (b: Pick<Block, "items">, p: PageRead): Line[] => linesOf(b.items.filter((i) => i >= 0).map((i) => p.pieces[i])).sort((x, y) => order(b, x) - order(b, y));
const order = (b: Pick<Block, "items">, l: Line) => Math.min(...l.items.map((i) => b.items.indexOf(i)));
/** Pieces that are not text, such as a photo, and spaces, which have no line of their own. */
const rest = (b: Block, lines: Line[]) => { const has = new Set(lines.flatMap((l) => l.items)); return b.items.filter((i) => !has.has(i)); };
const kindOf = (b: Block) => (b.kind === "List" ? "list" : b.kind === "Table" ? "table" : "plain");

function asList(b: Block, p: PageRead): ListItem[] {
  const lines = linesIn(b, p), drawn = new Set(findDots(p, linesOf(p.pieces)).flatMap((l) => (l.dot === undefined ? [] : l.items))), dot = (l: Line) => l.items.some((i) => drawn.has(i)), items: ListItem[] = [], labelled = lines.some((l) => dot(l) || BULLET.test(`${l.text} `) || NUMBER.test(l.text)), left = Math.min(...lines.map((l) => l.x0)), extra = rest(b, lines);
  for (const l of lines) {
    const mark = BULLET.exec(`${l.text} `)?.[1] ?? NUMBER.exec(l.text)?.[1];
    if (!items.length || !labelled || mark || dot(l)) { const label = mark && l.pieces.length > 1 && l.pieces[0].text.trim() === mark.trim() ? [l.pieces[0].id] : []; items.push({ label, body: l.items.filter((i) => !label.includes(i)), depth: (mark || dot(l)) && items.length && l.x0 > left + 10 ? 1 : 0 }); }
    else items.at(-1)!.body.push(...l.items);
  }
  if (items[0]) { items[0].depth = 0; items.at(-1)!.body.push(...extra); } return items;
}
function asTable(b: Block, p: PageRead): Cell[][] {
  const lines = linesIn(b, p).sort((x, y) => x.base - y.base || x.x0 - y.x0), rows: Line[][] = [];
  for (const l of lines) { const r = rows.at(-1); if (r && Math.abs(r[0].base - l.base) < 0.4 * Math.min(l.size, r[0].size)) r.push(l); else rows.push([l]); }
  // Columns are the gaps that no line crosses. A line across the whole table doesn't count.
  const wide = rows.filter((r) => r.length > 1).flat(), cuts: number[] = []; let end = -Infinity; for (const l of [...wide].sort((x, y) => x.x0 - y.x0)) { if (l.x0 - end > 4 && end > -Infinity) cuts.push((l.x0 + end) / 2); end = Math.max(end, l.x1); }
  const n = cuts.length + 1, extra = rest(b, lines);
  const cells = rows.map((r, y): Cell[] => { const row: Cell[] = Array.from({ length: n }, () => ({ items: [], head: y === 0, across: 1, down: 1 })); if (r.length === 1 && n > 1 && cuts.some((c) => r[0].x0 < c && r[0].x1 > c)) return [{ items: r[0].items, head: y === 0, across: n, down: 1 }]; for (const l of r) row[cuts.filter((c) => c < (l.x0 + l.x1) / 2).length].items.push(...l.items); return row; });
  if (extra.length) { if (cells[0]) cells[0][0].items.push(...extra); else cells.push([{ items: extra, head: false, across: 1, down: 1 }]); } return cells;
}
function shaped(b: Block, kind: Kind, p: PageRead): Block {
  const { list: _l, rows: _r, ...plain } = b, next: Block = { ...plain, kind };
  if (kind === "List") { next.list = asList(b, p); next.items = next.list.flatMap((x) => [...x.label, ...x.body]); }
  if (kind === "Table") { next.rows = asTable(b, p); next.items = next.rows.flat().flatMap((x) => x.items); }
  if (kind === "Figure" || kind === "Field") next.alt = b.alt ?? ""; return next;
}
const sized = (b: Block, p: PageRead): Block => { const boxes = b.items.map((i) => (i >= 0 ? p.pieces[i] : p.spots[-i - 1])), lines = linesIn(b, p); return { ...b, box: four(union(boxes)), text: b.kind === "List" ? b.list!.map((x) => words(linesOf([...x.label, ...x.body].filter((i) => i >= 0).map((i) => p.pieces[i])))).join("\n") : words(lines) || b.text }; };

/** Gives back the page's blocks with one change made. The old ones are left as they were, so a change can be undone. */
export function edit(blocks: Block[], p: PageRead, e: Edit): Block[] {
  const i = blocks.findIndex((b) => b.id === e.id), b = blocks[i]; if (!b) throw new CantEdit("That part is no longer on the page. Load the page again.");
  const put = (...x: Block[]) => [...blocks.slice(0, i), ...x, ...blocks.slice(i + 1)], fresh = () => `${p.index + 1}-${Math.max(...blocks.map((x) => +x.id.split("-")[1])) + 1}`;
  if (e.do === "kind") {
    if (b.items.some((k) => k < 0) && !["Field", "Table", "P"].includes(e.kind)) throw new CantEdit("A form field stays a form field."); if (e.kind === "Field" && !b.items.some((k) => k < 0)) throw new CantEdit("There is no form field here.");
    if ((e.kind === "List" || e.kind === "Table") && !linesIn(b, p).length) throw new CantEdit("There are no words here to make a list or a table from.");
    // What looked like a table and turned out to be columns of text is read one column after the other.
    if (b.rows && b.why === DOUBT && (e.kind === "P" || e.kind === "List")) { const wide = Math.max(...b.rows.map((r) => r.length)), from = +fresh().split("-")[1]; return put(...Array.from({ length: wide }, (_, k) => b.rows!.flatMap((r) => r[k]?.items ?? [])).filter((x) => x.length).map((items, k) => sized({ ...shaped({ ...b, items, id: k ? `${p.index + 1}-${from + k - 1}` : b.id }, e.kind, p), why: "changed by a person" }, p))); }
    return put(b.kind === e.kind ? b : { ...shaped(b, e.kind, p), why: "changed by a person" });
  }
  if (e.do === "alt") return put({ ...b, alt: e.alt.trim() });
  if (e.do === "move") { const left = blocks.filter((x) => x !== b), to = Math.max(0, Math.min(left.length, e.to)); return [...left.slice(0, to), b, ...left.slice(to)]; }
  if (e.do === "join") {
    const n = blocks[i + 1]; if (!n) throw new CantEdit("There is nothing after this part to join it with.");
    if (b.kind === "Field" || n.kind === "Field") throw new CantEdit("Form fields can't be joined. Each one needs its own label.");
    const both: Block = { ...b, items: [...b.items, ...n.items] }, same = kindOf(b) === kindOf(n);
    const made = kindOf(b) === "list" ? { ...both, list: [...b.list!, ...(same ? n.list! : [{ label: [], body: n.items, depth: 0 }])] } : kindOf(b) === "table" ? { ...both, rows: [...b.rows!, ...(same ? n.rows! : asTable(n, p).map((r) => r.map((c) => ({ ...c, head: false }))))] } : both;
    return [...blocks.slice(0, i), sized({ ...made, alt: b.alt || n.alt, why: "joined by a person" }, p), ...blocks.slice(i + 2)];
  }
  if (e.do === "split") {
    const lines = linesIn(b, p); if (b.kind === "Table") throw new CantEdit("Change the table to text first, then split it."); if (e.after < 1 || e.after >= lines.length) throw new CantEdit("Pick a line inside this part.");
    const cut = b.items.indexOf(lines[e.after].items.reduce((x, y) => (b.items.indexOf(x) < b.items.indexOf(y) ? x : y))), part = (items: number[], id: string): Block => { const x = { ...b, id, items, why: "split by a person" }; return sized(b.kind === "List" ? shaped(x, "List", p) : x, p); };
    return put(part(b.items.slice(0, cut), b.id), part(b.items.slice(cut), fresh()));
  }
  if (!b.rows) throw new CantEdit("Only a table has heading rows.");
  return put({ ...b, rows: b.rows.map((r, y) => { let x = 0; return r.map((c) => { const head = y < e.rows || x < e.cols; x += c.across; return { ...c, head }; }); }) });
}

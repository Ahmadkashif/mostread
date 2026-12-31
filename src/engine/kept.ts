import type { Block, Cell, Kind, Layout, ListItem } from "./layout.ts";
import { join } from "./layout.ts";
import type { PageRead, Piece } from "./page.ts";
import { isMark, isNode, type Node, walk } from "./tree.ts";

/** How much of the text the publisher's own tags cover, and whether they say more than "text". */
export function worth(tree: Node | null, pages: PageRead[]): { covered: number; good: boolean; why: string } {
  if (!tree) return { covered: 0, good: false, why: "The file had no tags." };
  const at = marksIn(tree); let all = 0, held = 0;
  pages.forEach((p) => { for (const x of p.pieces) if (x.kind === "text" && x.text.trim() && !x.artifact) { const n = x.text.replace(/\s/g, "").length; all += n; if (at.has(keyOf(p, x))) held += n; } });
  const covered = all ? held / all : 0, kinds = new Set([...walk(tree)].map((n) => n.type)), heads = [...kinds].some((k) => /^H[1-6]?$/.test(k)), rich = heads || kinds.has("Table") || kinds.has("L");
  if (covered < 0.9) return { covered, good: false, why: `The file's own tags covered ${Math.round(covered * 100)}% of its text.` };
  if (!rich || (!heads && pages.length > 2)) return { covered, good: false, why: heads || rich ? "The file's own tags had no headings." : "The file's own tags marked everything as plain text." };
  return { covered, good: true, why: "The file's own tags cover its text, so they are the starting point." };
}
const keyOf = (p: PageRead, x: Piece) => (x.was ? `${p.index}/${p.units[x.was.unit].form?.ref?.toString() ?? "page"}/${x.was.mcid}` : "");
function marksIn(tree: Node): Set<string> { const s = new Set<string>(); for (const n of walk(tree)) for (const k of n.kids) if (isMark(k)) s.add(`${k.page}/${k.stream ?? "page"}/${k.mcid}`); return s; }

const HOLDS = new Set(["Root", "Document", "Part", "Art", "Sect", "Div", "BlockQuote", "NonStruct", "Private", "Index"]), APART = new Set(["L", "TOC", "Table", "Figure", "Formula", "Form"]);
/** Turns the publisher's tags into the same blocks our own reading makes, so a person can check and change them in the same way. */
export function keep(tree: Node, pages: PageRead[], ours: Layout): Layout {
  const where = new Map<string, { page: number; ids: number[] }>(), fields = new Map(pages.flatMap((p) => p.spots.filter((s) => s.kind === "field").map((s) => [s.dict, { page: p.index, id: s.id, tip: s.tip }] as const)));
  for (const p of pages) for (const x of p.pieces) if (x.was && !x.artifact) { const k = keyOf(p, x), e = where.get(k); if (e) e.ids.push(x.id); else where.set(k, { page: p.index, ids: [x.id] }); }
  const tips = new Map(ours.pages.flatMap((p) => p.blocks.filter((b) => b.kind === "Field").flatMap((b) => b.items.map((i) => [`${b.page}/${i}`, b.alt ?? ""] as const)))); for (const f of fields.values()) if (f.tip) tips.set(`${f.page}/${-f.id - 1}`, f.tip);
  type Ref = { page: number; item: number }; const out: Omit<Block, "id">[][] = pages.map(() => []), used = pages.map(() => new Set<number>());
  const marks = (n: Node, skip = new Set<Node>()): Ref[] => n.kids.flatMap((k): Ref[] => {
    if (isNode(k)) return skip.has(k) ? [] : marks(k, skip);
    if (isMark(k)) { const w = where.get(`${k.page}/${k.stream ?? "page"}/${k.mcid}`); return (w?.ids ?? []).filter((i) => !used[w!.page].has(i)).map((item) => { used[w!.page].add(item); return { page: w!.page, item }; }); }
    const f = fields.get(k.annot); if (!f || used[f.page].has(-f.id - 1)) return []; used[f.page].add(-f.id - 1); return [{ page: f.page, item: -f.id - 1 }];
  });
  const wordsOf = (page: number, items: number[]) => join(items.filter((i) => i >= 0).map((i) => pages[page].pieces[i]).filter((x) => x.kind === "text"));
  const boxOf = (page: number, items: number[]): Block["box"] => { const b = items.map((i) => (i >= 0 ? pages[page].pieces[i] : pages[page].spots[-i - 1])); return [Math.min(...b.map((x) => x.x0)), Math.min(...b.map((x) => x.y0)), Math.max(...b.map((x) => x.x1)), Math.max(...b.map((x) => x.y1))].map((x) => Math.round(x * 10) / 10) as Block["box"]; };
  const put = (kind: Kind, refs: Ref[], more: (page: number) => Partial<Block> = () => ({})) => { for (const page of new Set(refs.map((r) => r.page))) { const items = refs.filter((r) => r.page === page).map((r) => r.item); if (!items.some((i) => i < 0 || pages[page].pieces[i].kind !== "text" || pages[page].pieces[i].text.trim())) { for (const i of items) used[page].delete(i); continue; } out[page].push({ page, kind, items, box: boxOf(page, items), text: wordsOf(page, items), ...more(page) }); } };
  const first = (n: Node): Node | undefined => [...walk(n)].find((x) => x !== n && APART.has(x.type));

  const list = (n: Node) => {
    const all: { page: number; depth: number; label: number[]; body: number[] }[] = [];
    const go = (l: Node, depth: number) => { for (const li of l.kids) { if (!isNode(li)) continue; if (li.type === "L" || li.type === "TOC") { go(li, all.length ? depth + 1 : depth); continue; }
      const inner = [...walk(li)].filter((x) => x !== li && (x.type === "L" || x.type === "TOC")).filter((x, _i, a) => !a.some((y) => y !== x && [...walk(y)].includes(x))), lbl = [...walk(li)].find((x) => x.type === "Lbl" && !inner.some((y) => [...walk(y)].includes(x))), label = lbl ? marks(lbl) : [], body = marks(li, new Set(inner));
      for (const page of new Set([...label, ...body].map((r) => r.page))) all.push({ page, depth, label: label.filter((r) => r.page === page).map((r) => r.item), body: body.filter((r) => r.page === page).map((r) => r.item) });
      for (const x of inner) go(x, depth + 1); } };
    go(n, 0);
    for (const page of new Set(all.map((x) => x.page))) { const mine = all.filter((x) => x.page === page), low = Math.min(...mine.map((x) => x.depth)); let last = -1; const items: ListItem[] = mine.map((x) => { last = Math.min(x.depth - low, last + 1); return { label: x.label, body: x.body, depth: last }; }); put("List", mine.flatMap((x) => [...x.label, ...x.body].map((item) => ({ page, item }))), () => ({ list: items })); }
  };
  const table = (n: Node) => {
    const rows = [...walk(n)].filter((x) => x.type === "TR").map((r) => r.kids.filter(isNode).filter((x) => x.type === "TD" || x.type === "TH").map((x) => ({ x, refs: marks(x) })));
    const mine = rows.map((r) => ({ r, page: r.flatMap((x) => x.refs)[0]?.page })); let page = mine.find((m) => m.page !== undefined)?.page; if (page === undefined) return; for (const m of mine) { m.page ??= page; page = m.page; }
    // Words that sit in the table's tag but in no cell stay as text before it.
    const loose = marks(n); if (loose.length) put("P", loose);
    for (const pg of new Set(mine.map((m) => m.page!))) { const cells: Cell[][] = mine.filter((m) => m.page === pg).map((m) => m.r.map(({ x, refs }) => ({ items: refs.filter((r) => r.page === pg).map((r) => r.item), head: x.type === "TH", across: Math.max(1, x.colSpan || 1), down: Math.max(1, x.rowSpan || 1) }))); put("Table", cells.flat().flatMap((x) => x.items.map((item) => ({ page: pg, item }))), () => ({ rows: cells })); }
  };
  const go = (n: Node, depth: number) => {
    const h = /^H([1-6])?$/.exec(n.type);
    if (n.type === "L" || n.type === "TOC") return list(n); if (n.type === "Table") return table(n);
    if (n.type === "Figure" || n.type === "Formula") return put("Figure", marks(n), () => ({ alt: n.alt }));
    if (n.type === "Form") { const refs = marks(n), id = refs.find((r) => r.item < 0); return put("Field", refs, () => ({ alt: n.alt || (id && (tips.get(`${id.page}/${id.item}`) ?? "")) || "" })); }
    // A part that only holds others is opened. So is a paragraph with a list, table or picture inside.
    if (HOLDS.has(n.type) || first(n)) { let loose: Ref[] = []; const flush = () => { if (loose.length) put(h ? (`H${h[1] ?? 1}` as Kind) : "P", loose); loose = []; };
      for (const k of n.kids) { if (isNode(k) && (HOLDS.has(n.type) || APART.has(k.type) || first(k))) { flush(); go(k, depth + 1); } else loose.push(...marks({ ...n, kids: [k] })); } flush(); return; }
    put(h ? (`H${h[1] ?? 1}` as Kind) : "P", marks(n));
  };
  go(tree, 0);
  // What the publisher left out: our reading of it goes in at the end of its page, for a person to look at.
  const layout: Layout = { ...ours, pages: ours.pages.map((o, page) => {
    const left = (i: number) => i >= 0 ? !used[page].has(i) && (pages[page].pieces[i].kind === "text" ? !!pages[page].pieces[i].text.trim() : false) && !pages[page].pieces[i].artifact : !used[page].has(i);
    for (const b of o.blocks) { const items = b.items.filter(left); if (items.length) out[page].push({ page, kind: b.kind === "Skip" ? "Skip" : b.kind === "Field" ? "Field" : "P", items, box: boxOf(page, items), text: wordsOf(page, items) || b.text, alt: b.kind === "Field" ? b.alt : undefined, why: "not in the file's own tags" }); }
    const art = pages[page].pieces.filter((x) => x.artifact && x.kind === "text" && x.text.trim() && !used[page].has(x.id)).map((x) => x.id); if (art.length) out[page].push({ page, kind: "Skip", items: art, box: boxOf(page, art), text: wordsOf(page, art), why: "marked as decoration by the publisher" });
    return { ...o, blocks: out[page].map((b, i) => ({ id: `${page + 1}-${i + 1}`, ...b })) };
  }) };
  // No main heading in the tags: use the title we read, if it is there as a block of its own.
  if (!layout.pages.some((p) => p.blocks.some((b) => b.kind === "H1"))) { const t = ours.pages.flatMap((p) => p.blocks).find((b) => b.kind === "H1"), same = t && layout.pages[t.page].blocks.find((b) => b.text === t.text && (b.kind === "P" || /^H/.test(b.kind))); if (same) same.kind = "H1"; }
  const h1 = layout.pages.flatMap((p) => p.blocks).find((b) => b.kind === "H1"); return { ...layout, title: (h1?.text || ours.title).slice(0, 160) };
}

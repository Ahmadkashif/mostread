import { arrOf, dictOf, get, look, N, nameOf, numOf, textOf } from "./font.ts";
import { isAddress } from "./layout.ts";
import type { Opened } from "./read.ts";
import { isMark, isNode, type Node, walk } from "./tree.ts";

export { linkFor, type Result, type RuleId, rules } from "./check-list.ts";
import { type Result, type RuleId, rules } from "./check-list.ts";

/** How light a colour is, by the WCAG formula. Null when the colour is a pattern or a kind we don't work out. */
export function light(colour: string): number | null {
  const v = colour.trim().replace(/^\d+:/, "").split(/[\s,]+/).map(Number); if (v.some((x) => !Number.isFinite(x)) || !colour.trim()) return null;
  const rgb = v.length === 1 ? [v[0], v[0], v[0]] : v.length === 3 ? v : v.length === 4 ? [0, 1, 2].map((i) => (1 - Math.min(1, v[i])) * (1 - Math.min(1, v[3]))) : null; if (!rgb) return null;
  const [r, g, b] = rgb.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function check(o: Opened): Result[] {
  const { doc, pages, tree } = o, c = doc.context, cat = doc.catalog, out: Result[] = [], nodes = tree ? [...walk(tree)] : [];
  const say = (id: RuleId, state: Result["state"], found: string, where: number[] = []) => out.push({ id, state, found, pages: [...new Set(where)].sort((a, b) => a - b).slice(0, 20) });
  const pageOf = (n: Node): number => { for (const x of walk(n)) for (const k of x.kids) if (!isNode(k)) return k.page; return 0; };
  const n = (k: number, one: string, many = one + "s") => `${k} ${k === 1 ? one : many}`;

  const marked = get(c, dictOf(c, cat.get(N("MarkInfo"))), "Marked")?.toString() === "true";
  say("tags", tree && marked && nodes.length > 1 ? "pass" : "fail", tree ? n(nodes.length - 1, "tag") : "No tags");

  const held = new Set<string>(); for (const x of nodes) for (const k of x.kids) if (isMark(k)) held.add(`${k.page}/${k.stream ?? "page"}/${k.mcid}`);
  let all = 0; const loose: number[] = [], unread: number[] = []; let letters = 0, bad = 0;
  for (const p of pages) for (const x of p.pieces) { if (x.kind === "path" || x.kind === "shade") continue; if (x.kind === "text") { if (!x.text.trim() && !x.unread) continue; letters += x.text.length + x.unread; bad += x.unread; if (x.unread && !x.artifact) unread.push(p.index); } all++; if (!x.artifact && !(x.was && held.has(`${p.index}/${p.units[x.was.unit].form?.ref?.toString() ?? "page"}/${x.was.mcid}`))) loose.push(p.index); }
  say("all", loose.length ? "fail" : "pass", loose.length ? `${loose.length} of ${n(all, "piece")} left out` : `${n(all, "piece")}, all placed`, loose);
  const blank = pages.filter((p) => !p.pieces.some((x) => x.kind === "text" && x.text.trim()) && p.pieces.some((x) => x.kind === "image" && (x.x1 - x.x0) * (x.y1 - x.y0) > 0.4 * p.width * p.height)).map((p) => p.index);
  say("words", blank.length || unread.length ? "fail" : "pass", blank.length ? `${n(blank.length, "page")} with a picture of text and no text` : bad ? `${n(bad, "letter")} of ${letters} can't be read` : `${n(letters, "letter")}`, blank.length ? blank : unread);

  const title = doc.getTitle()?.trim() ?? "", shows = get(c, dictOf(c, cat.get(N("ViewerPreferences"))), "DisplayDocTitle")?.toString() === "true";
  say("title", title && shows && !isAddress(title) && !/\.(pdf|docx?|indd|xlsx?)$/i.test(title) && !/^microsoft word/i.test(title) ? "pass" : "fail", title ? `"${title.slice(0, 80)}"${shows ? "" : ", not shown"}` : "No title");
  const lang = textOf(get(c, cat, "Lang")); say("language", /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(lang) ? "pass" : "fail", lang || "Not set");

  const heads = nodes.filter((x) => /^H[1-6]$/.test(x.type)), jumps: number[] = []; let last = 0; for (const h of heads) { const l = +h.type[1]; if (l > last + 1) jumps.push(pageOf(h)); last = l; }
  if (!heads.length) say("headings", pages.length > 2 ? "fail" : "person", "No headings"); else say("headings", jumps.length ? "fail" : "pass", jumps.length ? (+heads[0].type[1] !== 1 ? "The first heading is not the main heading" : `${n(jumps.length, "heading")} below a missing level`) : n(heads.length, "heading"), jumps);

  const pics = nodes.filter((x) => x.type === "Figure" || x.type === "Formula"), noAlt = pics.filter((x) => !x.alt); say("pictures", !pics.length ? "none" : noAlt.length ? "fail" : "person", !pics.length ? "No pictures" : noAlt.length ? `${noAlt.length} of ${pics.length} without a description` : `${n(pics.length, "picture")} described`, noAlt.map(pageOf));
  const lists = nodes.filter((x) => x.type === "L"), broken = lists.filter((l) => !l.kids.length || l.kids.some((k) => !isNode(k) || !["LI", "L", "Caption"].includes(k.type)) || l.kids.some((k) => isNode(k) && k.type === "LI" && !k.kids.some((b) => isNode(b) && b.type === "LBody")));
  say("lists", !lists.length ? "none" : broken.length ? "fail" : "pass", !lists.length ? "No lists" : broken.length ? `${broken.length} of ${n(lists.length, "list")} not built right` : n(lists.length, "list"), broken.map(pageOf));
  const tables = nodes.filter((x) => x.type === "Table"), headless: Node[] = [], ragged: Node[] = [];
  for (const t of tables) { const rows = [...walk(t)].filter((x) => x.type === "TR").map((r) => r.kids.filter(isNode)), width: number[] = rows.map(() => 0); if (!rows.flat().some((x) => x.type === "TH")) headless.push(t); rows.forEach((r, y) => { for (const x of r) for (let d = 0; d < Math.max(1, x.rowSpan || 1); d++) if (y + d < rows.length) width[y + d] += Math.max(1, x.colSpan || 1); }); if (new Set(width).size > 1) ragged.push(t); }
  say("tables", !tables.length ? "none" : headless.length || ragged.length ? "fail" : "pass", !tables.length ? "No tables" : headless.length ? `${headless.length} of ${n(tables.length, "table")} without heading cells` : ragged.length ? `${n(ragged.length, "table")} with uneven rows` : n(tables.length, "table"), [...headless, ...ragged].map(pageOf));

  const inTree = new Set(nodes.flatMap((x) => x.kids.flatMap((k) => ("annot" in k ? [k.annot] : [])))), links = pages.flatMap((p) => p.spots.filter((s) => s.kind === "link").map((s) => ({ s, page: p.index }))), mute = links.filter(({ s }) => !inTree.has(s.dict) || !textOf(get(c, s.dict, "Contents")).trim());
  say("links", !links.length ? "none" : mute.length ? "fail" : "pass", !links.length ? "No links" : mute.length ? `${mute.length} of ${n(links.length, "link")} without words` : n(links.length, "link"), mute.map((x) => x.page));
  const fields = pages.flatMap((p) => p.spots.filter((s) => s.kind === "field" && s.shown).map((s) => ({ s, page: p.index }))), bare = fields.filter(({ s }) => !inTree.has(s.dict) || !s.tip);
  say("fields", !fields.length ? "none" : bare.length ? "fail" : "pass", !fields.length ? "No form fields" : bare.length ? `${bare.length} of ${n(fields.length, "field")} without a label` : n(fields.length, "field"), bare.map((x) => x.page));
  const sheets = doc.getPages(), off = sheets.flatMap((p, i) => (arrOf(look(c, p.node.get(N("Annots")))).length && nameOf(get(c, p.node, "Tabs")) !== "S" ? [i] : [])); say("tab", off.length ? "fail" : "pass", off.length ? `${n(off.length, "page")} in another order` : "Follows the structure", off);
  const enc = dictOf(c, c.trailerInfo.Encrypt), may = !enc || (numOf(get(c, enc, "P"), -1) & 512) !== 0; say("open", may ? "pass" : "fail", may ? "Open to screen readers" : "The file's protection keeps screen readers out");
  const marks = !!dictOf(c, get(c, dictOf(c, cat.get(N("Outlines"))), "First")); say("bookmarks", sheets.length <= 4 ? "none" : marks ? "pass" : "fail", sheets.length <= 4 ? "Short file" : marks ? "Has bookmarks" : `${sheets.length} pages and no bookmarks`);
  // Only text with nothing filled or drawn behind it, so the paper is white.
  const pale: number[] = []; let paleLetters = 0; for (const p of pages) { const back = p.pieces.filter((x) => (x.kind === "path" && x.filled) || x.kind === "image" || x.kind === "shade"); for (const x of p.pieces) if (x.kind === "text" && x.text.trim() && !x.hidden) { const l = light(x.colour); if (l === null || back.some((b) => b.id < x.id && b.x0 <= x.x0 + 1 && b.x1 >= x.x1 - 1 && b.y0 <= x.y0 + 1 && b.y1 >= x.y1 - 1)) continue; const need = x.size >= 18 || (x.bold && x.size >= 14) ? 3 : 4.5; if (l < 0.95 && 1.05 / (l + 0.05) < need - 0.02) { pale.push(p.index); paleLetters += x.text.trim().length; } } }
  say("contrast", pale.length ? "fail" : "person", pale.length ? `${n(paleLetters, "letter")} too pale` : "No pale text on white found. Text on colours is not measured", pale);
  say("order", "person", "Read it through once"); return out;
}

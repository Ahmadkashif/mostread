import { PDFArray, PDFDict, type PDFDocument, PDFHexString, PDFName, PDFNumber, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";
import { bytesOf } from "./content.ts";
import { arrOf, dictOf, get, look, N, nameOf, numOf, textOf } from "./font.ts";
import type { Block, Cell, Layout } from "./layout.ts";
import { type PageRead, type Spot, viewOf } from "./page.ts";

export type Facts = { title: string; lang: string; now?: Date };
/** A tag being built. Its parts are put in reading order at the end. */
type El = { ref: PDFRef; dict: PDFDict; type: string; parent: El | null; kids: { at: number; o: PDFObject | El }[]; page: number };
const isEl = (o: PDFObject | El): o is El => "kids" in o;
const text = (s: string) => PDFHexString.fromText(s);
const SHOW = new Set(["Tj", "TJ", "'", '"']), PATH = new Set(["m", "l", "c", "v", "y", "h", "re"]);

/** Writes new tags for the whole file. The page looks the same: only the marks around the drawing commands change. */
export function writeTags(doc: PDFDocument, pages: PageRead[], layout: Layout, facts: Facts): { links: number; fields: number } {
  const c = doc.context, root = c.obj({ Type: "StructTreeRoot" }) as PDFDict, rootRef = c.register(root), nums: { key: number; value: PDFObject }[] = [];
  let at = 0, key = 0, links = 0, fields = 0;
  const el = (type: string, parent: El | null, page: number, more: Record<string, PDFObject> = {}): El => { const dict = c.obj({ Type: "StructElem", S: type }) as PDFDict; for (const [k, v] of Object.entries(more)) dict.set(N(k), v); const e: El = { ref: c.register(dict), dict, type, parent, kids: [], page }; if (parent) parent.kids.push({ at: at++, o: e }); return e; };
  const attrs = (o: Record<string, PDFObject | string | number>) => c.obj(o as never) as unknown as PDFDict;
  unlink(doc);
  const top = el("Document", null, 0);

  const sheets = doc.getPages(), heads: { text: string; level: number; page: number; y: number }[] = [];
  layout.pages.forEach((lp, pi) => {
    const read = pages[pi], sheet = sheets[pi], owner = new Map<number, { e: El; at: number }>(), used = new Set<number>(), pageRef = sheet.ref, spots = read.spots, linkOf = new Map<number, El>();
    const over = (id: number): Spot | undefined => { const p = read.pieces[id]; const x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2; return spots.find((s) => s.kind === "link" && x > s.x0 - 0.5 && x < s.x1 + 0.5 && y > s.y0 - 1 && y < s.y1 + 1); };
    const own = (e: El, items: number[]) => {
      let link = null as { s: Spot; e: El } | null;
      for (const i of items) {
        if (i < 0) { link = null; field(e, spots[-i - 1]); continue; }
        const p = read.pieces[i]; if (!p || used.has(i)) continue; used.add(i);
        const s: Spot | undefined = p.kind === "text" && p.text.trim() ? over(i) : link && p.kind === "text" ? link.s : undefined;
        if (s) { if (link?.s !== s) { let le = linkOf.get(s.id); if (!le) { le = makeLink(e, s); linkOf.set(s.id, le); } link = { s, e: le }; } owner.set(i, { e: link!.e, at: at++ }); }
        else { link = null; owner.set(i, { e, at: at++ }); }
      }
    };
    const annotRef = (id: number) => arrOf(look(c, sheet.node.get(N("Annots"))))[id];
    const object = (e: El, id: number) => { const r = annotRef(id), d = dictOf(c, r); if (!d || !(r instanceof PDFRef)) return; e.kids.push({ at: at++, o: attrs({ Type: "OBJR", Obj: r, Pg: pageRef }) }); d.set(N("StructParent"), PDFNumber.of(key)); nums.push({ key: key++, value: e.ref }); };
    const makeLink = (parent: El, s: Spot) => { links++; const e = el("Link", parent, pi); object(e, s.id); return e; };
    const field = (parent: El, s: Spot | undefined, label?: string) => {
      if (!s || linkOf.has(-s.id - 1)) return; fields++; const e = el("Form", parent, pi); linkOf.set(-s.id - 1, e); object(e, s.id);
      const say = (label ?? s.tip).trim(); if (say) { let d: PDFDict | undefined = s.dict; for (let i = 0; d && !d.get(N("T")) && !d.get(N("FT")) && i < 20; i++) d = dictOf(c, d.get(N("Parent"))); (s.type === "radio" ? s.dict : d ?? s.dict).set(N("TU"), text(say)); e.dict.set(N("Alt"), text(say)); }
    };
    const boxOf = (b: Block) => { const [x0, y0, x1, y1] = b.box, [a, bb, cc, d, tx, ty] = viewOf(sheet).m, det = a * d - bb * cc, back = (x: number, y: number) => [(d * (x - tx) - cc * (y - ty)) / det, (-bb * (x - tx) + a * (y - ty)) / det], p = back(x0, y0), q = back(x1, y1); return c.obj([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])].map((n) => Math.round(n * 100) / 100)); };

    for (const b of lp.blocks) {
      if (b.kind === "Skip") continue;
      if (b.kind === "Figure") {
        const under: Spot | undefined = b.items.map((i): Spot | undefined => (i >= 0 ? over(i) : undefined)).find((x) => x), s: Spot | undefined = under; let parent: El = top; if (s) { parent = linkOf.get(s.id) ?? makeLink(top, s); linkOf.set(s.id, parent); }
        const e = el("Figure", parent, pi, { A: attrs({ O: "Layout", BBox: boxOf(b), Placement: "Block" }) }); if (b.alt?.trim()) e.dict.set(N("Alt"), text(b.alt.trim()));
        for (const i of b.items) if (i >= 0 && !used.has(i)) { used.add(i); owner.set(i, { e, at: at++ }); } else if (i < 0) field(top, spots[-i - 1]); continue;
      }
      if (b.kind === "Field") { for (const i of b.items) if (i < 0) field(top, spots[-i - 1], b.alt); own(el("P", top, pi), b.items.filter((i) => i >= 0)); continue; }
      if (b.kind === "List" && b.list) {
        const open: { l: El; body: El | null }[] = [{ l: el("L", top, pi, { A: attrs({ O: "List", ListNumbering: /^\s*[(\d]/.test(b.text) ? "Decimal" : "Disc" }) }), body: null }];
        for (const it of b.list) {
          while (open.length > it.depth + 1) open.pop(); while (open.length < it.depth + 1 && open.at(-1)!.body) open.push({ l: el("L", open.at(-1)!.body!, pi), body: null });
          const li = el("LI", open.at(-1)!.l, pi); const alone = !it.body.length; if (it.label.length && !alone) own(el("Lbl", li, pi), it.label); const body = el("LBody", li, pi); own(body, alone ? it.label : it.body); open.at(-1)!.body = body;
        }
        continue;
      }
      if (b.kind === "Table" && b.rows) {
        const t = el("Table", top, pi, b.alt?.trim() ? { A: attrs({ O: "Table", Summary: text(b.alt.trim()) }) } : {}), headRows = b.rows.findIndex((r) => !r.length || !r.every((x) => x.head));
        square(b.rows).forEach((r, ri) => { const tr = el("TR", t, pi); for (const x of r) { const a: Record<string, PDFObject | string | number> = { O: "Table" }; if (x.head) a.Scope = headRows === -1 || ri < Math.max(headRows, 0) ? "Column" : "Row"; if (x.across > 1) a.ColSpan = x.across; if (x.down > 1) a.RowSpan = x.down; own(el(x.head ? "TH" : "TD", tr, pi, Object.keys(a).length > 1 ? { A: attrs(a) } : {}), x.items); } });
        continue;
      }
      const e = el(b.kind === "List" || b.kind === "Table" ? "P" : b.kind, top, pi); own(e, b.items); if (/^H/.test(b.kind)) heads.push({ text: b.text, level: +b.kind[1], page: pi, y: b.box[1] });
    }
    // Links over nothing we tagged, and other notes on the page, still need a place in the structure.
    for (const s of spots) if (s.kind === "link" && !linkOf.has(s.id)) linkOf.set(s.id, makeLink(el("P", top, pi), s)); else if (s.kind === "field" && s.shown && !linkOf.has(-s.id - 1)) field(top, s);
    const said = new Map<El, string>(); for (const [i, o] of owner) if (o.e.type === "Link") said.set(o.e, (said.get(o.e) ?? "") + read.pieces[i].text);
    for (const s of spots) if (s.kind === "link") {
      const words = (said.get(linkOf.get(s.id)!) ?? "").replace(/\s+/g, " ").trim();
      if (!textOf(get(c, s.dict, "Contents")).trim()) s.dict.set(N("Contents"), text(words || (s.url ? `Link to ${s.url}` : "Link to another place in this document")));
    }
    arrOf(look(c, sheet.node.get(N("Annots")))).forEach((r, id) => { const d = dictOf(c, r), sub = nameOf(get(c, d, "Subtype")); if (!d || !sub || sub === "Link" || sub === "Widget" || sub === "Popup" || numOf(get(c, d, "F")) & 2) return; object(el("Annot", top, pi), id); if (!textOf(get(c, d, "Contents")).trim()) d.set(N("Contents"), text(`Note on the page (${sub})`)); });
    if (arrOf(look(c, sheet.node.get(N("Annots")))).length) sheet.node.set(N("Tabs"), PDFName.of("S"));

    // Write the drawing commands again with the new marks.
    const kidsOf = new Map<number, number[]>(); read.units.forEach((u, i) => { if (u.parent) kidsOf.set(u.parent.unit, [...(kidsOf.get(u.parent.unit) ?? []), i]); });
    const byUnit = read.units.map(() => new Map<number, number>()); for (const p of read.pieces) byUnit[p.unit].set(p.from, p.id);
    const write = (ui: number, stream: PDFRef | null) => {
      const unit = read.units[ui], starts = byUnit[ui], out: string[] = [], own2: PDFObject[] = [], names = new Map<number, { name: string; ref: PDFRef }>(), myKey = key++; let open: { e: El | null; at: number } | null = null, until = -1; const keep: boolean[] = [];
      for (const k of kidsOf.get(ui) ?? []) { const f = read.units[k].form!, ref = c.nextRef(); names.set(read.units[k].parent!.op, { name: `Mr${k}`, ref }); const w = write(k, ref), d = PDFDict.withContext(c); for (const [a, v] of f.stream.dict.entries()) if (!["/Filter", "/DecodeParms", "/Length", "/StructParent", "/StructParents", "/Resources"].includes(a.toString())) d.set(a, v); const s = c.flateStream(bytesOf(w.out)); for (const [a, v] of s.dict.entries()) d.set(a, v); d.set(N("Resources"), w.resources); if (w.marks) d.set(N("StructParents"), PDFNumber.of(w.key)); (s as unknown as { dict: PDFDict }).dict = d; c.assign(ref, s); }
      const close = () => { if (open) out.push("EMC"); open = null; };
      const begin = (id: number | undefined) => {
        const o = id === undefined ? undefined : owner.get(id), e = o?.e ?? null;
        if (open && open.e === e && (!e || o!.at === open.at + 1)) { open.at = o?.at ?? 0; return; }
        close(); if (!e) { out.push("/Artifact BMC"); open = { e: null, at: 0 }; return; }
        const mcid = own2.length; own2.push(e.ref); out.push(`/${e.type} <</MCID ${mcid}>> BDC`); open = { e, at: o!.at };
        e.kids.push({ at: o!.at, o: stream || e.page !== pi ? attrs({ Type: "MCR", Pg: pageRef, MCID: mcid, ...(stream ? { Stm: stream } : {}) }) : PDFNumber.of(mcid) }); if (!e.dict.get(N("Pg"))) e.dict.set(N("Pg"), pageRef);
      };
      unit.ops.forEach((o, i) => {
        if (o.op === "BMC" || o.op === "BDC") { const tag = o.args[0]?.t === "name" ? o.args[0].v : "", d = o.args[1], stay = tag === "OC" || (tag !== "Artifact" && d?.t === "dict" && d.v.has("ActualText") && !d.v.has("MCID")); keep.push(stay); if (stay) { close(); out.push(o.raw); } return; }
        if (o.op === "EMC") { if (keep.pop()) { close(); out.push("EMC"); } return; }
        if (o.op === "MP" || o.op === "DP") return;
        const sub = names.get(i); if (sub) { close(); out.push(`/${sub.name} Do`); return; }
        if (i > until && (o.op === "BT" || o.op === "ET" || o.op === "q" || o.op === "Q")) close();
        const id = starts.get(i); if (id !== undefined) { begin(id); until = read.pieces[id].to; } else if (SHOW.has(o.op) || o.op === "Do" || o.op === "sh" || o.op === "BI") begin(undefined); else if (PATH.has(o.op) && i > until && open?.e) close();
        out.push(o.raw);
      });
      while (keep.length) if (keep.pop()) { close(); out.push("EMC"); } close();
      let resources = PDFDict.withContext(c); for (const [a, v] of unit.resources?.entries() ?? []) resources.set(a, v);
      if (names.size) { const xo = PDFDict.withContext(c), used2 = new Set(unit.ops.filter((o, i) => o.op === "Do" && !names.has(i)).map((o) => (o.args[0]?.t === "name" ? o.args[0].v : ""))); for (const [a, v] of dictOf(c, resources.get(N("XObject")))?.entries() ?? []) if (used2.has(a.decodeText())) xo.set(a, v); for (const x of names.values()) xo.set(N(x.name), x.ref); resources.set(N("XObject"), xo); }
      if (own2.length) nums.push({ key: myKey, value: c.obj(own2) }); return { out, resources, key: myKey, marks: own2.length };
    };
    if (!read.units[0].ops.length) return;
    const w = write(0, null); sheet.node.set(N("Contents"), c.register(c.flateStream(bytesOf(w.out)))); sheet.node.set(N("Resources"), w.resources); if (w.marks) sheet.node.set(N("StructParents"), PDFNumber.of(w.key));
  });

  // Put the parts of each tag in reading order, and leave out tags that hold nothing.
  const finish = (e: El): boolean => {
    const kids = e.kids.sort((a, b) => a.at - b.at).filter((k) => !isEl(k.o) || finish(k.o)); if (e.type === "LI" && !kids.length) return false;
    if (!kids.length && !["TD", "TH", "Document"].includes(e.type)) return false;
    e.dict.set(N("P"), e.parent?.ref ?? rootRef); const list = kids.map((k) => (isEl(k.o) ? k.o.ref : k.o)); if (list.length) e.dict.set(N("K"), list.length === 1 ? list[0] : c.obj(list)); return true;
  };
  finish(top); root.set(N("K"), top.ref); root.set(N("ParentTree"), c.register(c.obj({ Nums: nums.sort((a, b) => a.key - b.key).flatMap((n) => [PDFNumber.of(n.key), n.value]) }))); root.set(N("ParentTreeNextKey"), PDFNumber.of(key));
  const cat = doc.catalog; cat.set(N("StructTreeRoot"), rootRef); cat.set(N("MarkInfo"), c.obj({ Marked: true })); cat.set(N("Lang"), text(facts.lang));
  const view = dictOf(c, cat.get(N("ViewerPreferences"))) ?? PDFDict.withContext(c); view.set(N("DisplayDocTitle"), c.obj(true)); cat.set(N("ViewerPreferences"), view);
  doc.setTitle(facts.title); doc.setModificationDate(facts.now ?? new Date()); meta(doc, facts);
  if (sheets.length > 4 && heads.length > 2 && !dictOf(c, cat.get(N("Outlines")))?.get(N("First"))) outline(doc, heads);
  sweep(doc); return { links, fields };
}

/** Every row must fill the same number of columns, and no two cells may share a place. */
export function square(rows: Cell[][]): Cell[][] {
  const taken: boolean[][] = rows.map(() => []), out = rows.map((r, y) => r.map((c) => {
    let x = 0; while (taken[y][x]) x++; let across = 1; while (across < c.across && !taken[y][x + across]) across++;
    let down = 1; while (down < c.down && y + down < rows.length && Array.from({ length: across }, (_, k) => !taken[y + down][x + k]).every(Boolean)) down++;
    for (let a = 0; a < down; a++) for (let b = 0; b < across; b++) taken[y + a][x + b] = true; return { ...c, across, down };
  }));
  const wide = Math.max(0, ...taken.map((t) => t.length));
  taken.forEach((t, y) => { for (let x = 0; x < wide; x++) if (!t[x]) out[y].push({ items: [], head: false, across: 1, down: 1 }); });
  return out;
}

/** Takes out the old structure, so nothing points at it. */
function unlink(doc: PDFDocument) {
  const c = doc.context, cat = doc.catalog; for (const k of ["StructTreeRoot", "MarkInfo", "Perms", "PieceInfo"]) cat.delete(N(k));
  dictOf(c, cat.get(N("AcroForm")))?.delete(N("XFA"));
  for (const p of doc.getPages()) p.node.delete(N("StructParents"));
  for (const [, o] of c.enumerateIndirectObjects()) { const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null; if (!d) continue; d.delete(N("StructParent")); d.delete(N("CIDSet")); if (nameOf(d.get(N("Type"))) === "Filespec") { const f = d.get(N("UF")) ?? d.get(N("F")); if (f) { d.set(N("F"), f); d.set(N("UF"), f); } } if (o instanceof PDFStream) d.delete(N("StructParents")); if (d.get(N("SD")) && !d.get(N("Type"))) d.delete(N("SD")); if (d.get(N("SE")) && d.get(N("Title"))) d.delete(N("SE")); }
  // Layers need a name, and may not switch themselves on and off.
  const oc = dictOf(c, cat.get(N("OCProperties"))); for (const x of [oc?.get(N("D")), ...arrOf(get(c, oc, "Configs"))]) { const d = dictOf(c, x); if (!d) continue; d.delete(N("AS")); if (!textOf(get(c, d, "Name"))) d.set(N("Name"), text("Layers")); }
  // Notes written straight in the page's list can't be pointed at. Give each a number of its own.
  for (const p of doc.getPages()) { const a = look(c, p.node.get(N("Annots"))); if (a instanceof PDFArray) for (let i = 0; i < a.size(); i++) { const x = a.get(i); if (x instanceof PDFDict) { x.delete(N("StructParent")); a.set(i, c.register(x)); } } }
}
function meta(doc: PDFDocument, f: Facts) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ""), iso = (f.now ?? new Date()).toISOString().slice(0, 19) + "Z", author = doc.getAuthor();
  const xml = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(f.title)}</rdf:li></rdf:Alt></dc:title><dc:language><rdf:Bag><rdf:li>${esc(f.lang)}</rdf:li></rdf:Bag></dc:language>${author ? `<dc:creator><rdf:Seq><rdf:li>${esc(author)}</rdf:li></rdf:Seq></dc:creator>` : ""}<xmp:ModifyDate>${iso}</xmp:ModifyDate></rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`;
  const c = doc.context; doc.catalog.set(N("Metadata"), c.register(c.stream(new TextEncoder().encode(xml), { Type: "Metadata", Subtype: "XML" })));
}
/** Bookmarks, made from the headings, for a longer document that has none. */
function outline(doc: PDFDocument, heads: { text: string; level: number; page: number; y: number }[]) {
  type Mark = { ref: PDFRef; d: PDFDict; level: number; kids: Mark[] }; const c = doc.context, root = c.obj({ Type: "Outlines" }) as PDFDict, rootRef = c.register(root), top: Mark = { ref: rootRef, d: root, level: 0, kids: [] }, open = [top];
  for (const h of heads.slice(0, 2000)) { const p = doc.getPage(h.page), [, , , dd, , ty] = viewOf(p).m, y = p.getRotation().angle ? null : (h.y - 6 - ty) / dd, d = c.obj({ Dest: [p.ref, "XYZ", null, y, null] }) as PDFDict; d.set(N("Title"), text(h.text.slice(0, 200))); while (open.at(-1)!.level >= h.level) open.pop(); const m = { ref: c.register(d), d, level: h.level, kids: [] }; open.at(-1)!.kids.push(m); open.push(m); }
  const tie = (m: Mark): void => { if (!m.kids.length) return; m.d.set(N("First"), m.kids[0].ref); m.d.set(N("Last"), m.kids.at(-1)!.ref); m.d.set(N("Count"), PDFNumber.of(m === top ? m.kids.length : -m.kids.length)); m.kids.forEach((k, i) => { k.d.set(N("Parent"), m.ref); if (i) k.d.set(N("Prev"), m.kids[i - 1].ref); if (i < m.kids.length - 1) k.d.set(N("Next"), m.kids[i + 1].ref); tie(k); }); };
  tie(top); doc.catalog.set(N("Outlines"), rootRef);
}
/** Leaves out what nothing points at any more, such as the old tags. */
function sweep(doc: PDFDocument) {
  const c = doc.context, seen = new Set<string>(), todo: PDFObject[] = [c.trailerInfo.Root, c.trailerInfo.Info, c.trailerInfo.ID].filter((x): x is PDFObject => !!x);
  while (todo.length) { const o = todo.pop()!; if (o instanceof PDFRef) { const k = o.toString(); if (seen.has(k)) continue; seen.add(k); const x = c.lookup(o); if (x) todo.push(x); } else if (o instanceof PDFDict) todo.push(...o.values()); else if (o instanceof PDFStream) todo.push(o.dict); else if (o instanceof PDFArray) todo.push(...o.asArray()); }
  for (const [r] of c.enumerateIndirectObjects()) if (!seen.has(r.toString())) c.delete(r);
}

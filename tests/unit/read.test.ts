import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { Kind } from "../../src/engine/layout";
import { buildJob, guessLang, pack, readJob, unpack, wordsJob } from "../../src/engine/run";
import { draw, paper, readBack } from "../papers";

const shape = async (name: string) => { const r = await readJob(await paper(name), "auto"); return { r, blocks: r.pages.flatMap((p) => p.blocks), kinds: r.pages.flatMap((p) => p.blocks.map((b) => b.kind)) }; };
const build = async (name: string, change: (r: Awaited<ReturnType<typeof readJob>>) => void = () => {}) => { const bytes = await paper(name), r = await readJob(bytes, "auto"); change(r); return { r, was: bytes, out: await buildJob(bytes, { do: "build", title: r.title, lang: r.lang, pages: r.pages }) }; };

describe("pages printed from Chrome, which draws its bullets as shapes", () => {
  const chrome = async (name: string) => { const bytes = new Uint8Array(readFileSync(new URL(`../files/chrome-${name}.pdf`, import.meta.url))), r = await readJob(bytes, "auto"); return { bytes, r, lists: r.pages[0].blocks.filter((b) => b.kind === "List") }; };
  test.each(["round", "open", "square"])("%s bullets", async (name) => {
    const { bytes, r, lists } = await chrome(name); expect(lists).toHaveLength(1); expect(lists[0].text.split("\n")).toEqual(["Take your lines", "Empty the bilge", "Lock the gate"]);
    expect(r.pages[0].blocks.map((b) => b.kind)).toEqual(["H1", "P", "List", "P"]); expect(r.title, "not about:blank").toBe("Harbor rules");
    const o = await buildJob(bytes, { do: "build", title: r.title, lang: r.lang, pages: r.pages }), back = await readBack(o.pdf); expect(back.roles.L).toBe(1); expect(back.roles.LI).toBe(3); expect(o.lost).toEqual([]);
    expect(o.said.map((s) => s.say)).toEqual(["Heading level 1, Harbor rules", expect.stringContaining("Every boat owner"), "List with 3 items", "Take your lines", "Empty the bilge", "Lock the gate", expect.stringContaining("Call the office")]);
  });
  test("numbers, letters and roman numbers", async () => { const { lists } = await chrome("number"); expect(lists.map((l) => l.list!.length)).toEqual([3, 2, 3]); expect(lists[2].text).toBe("I. Roman one\nII. Roman two\nIII. Roman three"); });
  test("lists inside lists, three deep, and bullets under a number", async () => {
    const { bytes, r, lists } = await chrome("nested"); expect(lists[0].list!.map((x) => x.depth)).toEqual([0, 1, 1, 2, 2, 0, 1, 0]); expect(lists[0].text).toContain("long enough to wrap over the end of the line, so that the second line of this item has to join"); expect(lists[1].list!.map((x) => x.depth)).toEqual([0, 1, 1, 0]);
    const o = await buildJob(bytes, { do: "build", title: r.title, lang: r.lang, pages: r.pages }); expect((await readBack(o.pdf)).roles).toMatchObject({ L: 6, LI: 12 }); expect(o.lost).toEqual([]);
  });
  test("a second paragraph stays in its item", async () => { const { lists } = await chrome("paras"); expect(lists.map((l) => l.text)).toEqual(["First item has a paragraph. And a second paragraph under it.\nSecond item is short."]); });
  test.each(["notlist", "unseen-shapes"])("a colour key, dots on a plan and a square in a sentence are not lists: %s", async (name) => { const { r, lists } = await chrome(name); expect(lists).toEqual([]); expect(r.title).toBe("Parks map"); });
  test("a person can turn the list into text and back", async () => {
    const { edit } = await import("../../src/engine/edit"), { r, lists } = await chrome("round"), page = unpack(r.pages[0].drawn), flat = edit(r.pages[0].blocks, page, { do: "kind", id: lists[0].id, kind: "P" }); expect(flat.find((b) => b.id === lists[0].id)!.list).toBeUndefined();
    expect(edit(flat, page, { do: "kind", id: lists[0].id, kind: "List" }).find((b) => b.id === lists[0].id)!.list).toHaveLength(3);
  });
});
test.each(["about:blank", "https://town.example.com/permits", "http://town.example.com", "file:///C:/Users/me/form.html", "www.example.com", "town.example.com/permits/dogs"])("the address %s is not a title", async (address) => {
  const { PDFDocument } = await import("@cantoo/pdf-lib"), d = await PDFDocument.load(await paper("select-board")); d.setTitle(address, { showInWindowTitleBar: true }); const r = await readJob(await d.save(), "auto"); expect(r.title).toBe("Select Board agenda"); expect(r.before.find((x) => x.id === "title")!.state).toBe("fail");
});
test("a title that only mentions an address stays", async () => { const { isAddress } = await import("../../src/engine/layout"); for (const t of ["About the harbor", "Pay at www.example.com or by post", "File a claim", "Notes: spring 2026", "Fees and/or fines"]) expect(isAddress(t), t).toBe(false); });

describe("each kind of block, on an ordinary document", () => {
  test("agenda: headings, text and numbered lists", async () => {
    const { r, blocks, kinds } = await shape("select-board");
    expect(kinds).toEqual(["H1", "P", "P", "H2", "List", "H2", "List", "H2", "List", "H2", "P", "P"]); expect(r.title).toBe("Select Board agenda"); expect(r.lang).toBe("en-US"); expect(r.made).toBe("2026-12-04");
    expect(blocks[4].list).toHaveLength(3); expect(blocks[6].text).toContain("which parts of the work can wait until spring"); expect(r.facts.links).toBe(1);
  });
  test("permit: every field follows its own label", async () => {
    const { r, blocks } = await shape("building"), fields = blocks.filter((b) => b.kind === "Field"); expect(r.facts.fields).toBe(12);
    expect(fields.map((f) => f.alt)).toEqual(["Name of applicant", "Mailing address", "Telephone", "Email", "Street address of the work", "Estimated cost", "New building", "Addition", "Roof or siding", "Demolition", "Signature", "Date"]);
    for (const f of fields) { const i = blocks.indexOf(f); expect([blocks[i - 1]?.text, blocks[i + 1]?.text], f.alt).toContain(f.alt); }
    expect(r.title, "a title left by Word is not a title").toBe("Building permit application");
  });
  test("two columns saved out of order are read down one column, then the other", async () => {
    const { blocks } = await shape("recycling"), heads = blocks.filter((b) => /^H/.test(b.kind)).map((b) => b.text); expect(heads).toEqual(["What goes in the recycling bin", "Yes, please", "Too big for the bin?", "Not in the bin", "When we collect"]);
    expect(blocks.find((b) => b.kind === "Figure")).toMatchObject({ alt: "" }); expect(blocks.filter((b) => b.kind === "List").map((b) => b.list!.length)).toEqual([4, 4]); expect(blocks.at(-1)!.text).toContain("200 Quarry Road");
  });
  test("budget: tables with a heading row and even rows", async () => {
    const { blocks } = await shape("budget"), [a, b] = blocks.filter((x) => x.kind === "Table"); expect(a.rows!.map((r) => r.length)).toEqual([4, 4, 4, 4, 4, 4, 4]); expect(b.rows!.map((r) => r.length)).toEqual([3, 3, 3, 3, 3]);
    expect(a.rows![0].every((c) => c.head)).toBe(true); expect(a.rows![2][1].head).toBe(false);
  });
  test("Spanish is seen as Spanish", async () => { expect((await shape("aviso")).r.lang).toBe("es-US"); });
  test("a file with good tags of its own keeps them", async () => {
    const { r, kinds } = await shape("town-news"); expect(r).toMatchObject({ source: "tags", hasTags: true }); expect(kinds).toEqual(["H1", "P", "H2", "P", "H2", "P"]);
    expect((await readJob(await paper("town-news"), "fresh")).source).toBe("read"); expect((await readJob(await paper("budget"), "tags")).source, "a file without tags is read").toBe("read");
  });
  test("a scan is seen as a scan", async () => { const { r } = await shape("water"); expect(r.pages[0].scan).toBe(true); expect(r.facts).toMatchObject({ scans: [0], letters: 0 }); expect(r.title).toBe(""); });
});

test.each([["en-US", "The board of the town is open to the public and it is for all of us"], ["es-US", "El agua de los pueblos que es para una casa de los vecinos"], ["fr", "Les eaux des villes est pour une maison pour le voisin et des amis"], ["de", "Der Rat und die Stadt für das Wasser ist der Plan und das Haus"], ["pt", "Os vizinhos não são para uma casa com água para os outros não"], ["vi", "của và các được không cho của và các"], ["ht", "nan yo pou ak ou gen nan yo pou"], ["tl", "ang ng sa mga ay para ang ng sa mga"], ["en-US", "Form 1040"]])("the language guess: %s", (lang, text) => expect(guessLang(text)).toBe(lang));

describe("the finished file", () => {
  test.each(["building", "recycling", "select", "dog", "aviso", "budget", "planning", "master", "town-news"])("%s: no words lost, title, language and tags set", async (name) => {
    const { r, was, out } = await build(name), a = await readBack(was), b = await readBack(out.pdf), bare = (s: string) => s.replace(/\s/g, "");
    expect(b.pages.map(bare)).toEqual(a.pages.map(bare)); expect(out.lost).toEqual([]); expect(b.title).toBe(r.title); expect(b.lang).toBe(r.lang);
    for (const h of ["H1", "H2"]) expect(b.roles[h] ?? 0, h).toBe(r.pages.flatMap((p) => p.blocks).filter((x) => x.kind === h).length);
    expect(out.checks.filter((c) => c.state === "fail").map((c) => c.id)).toEqual(name === "recycling" ? ["pictures"] : name === "dog" ? ["fields"] : []);
  });
  test("lists, tables and links reach another reader", async () => {
    const list = await readBack((await build("select")).out.pdf); expect(list.roles).toMatchObject({ L: 3, LI: 8, LBody: 8, Link: 1 });
    const table = await readBack((await build("budget")).out.pdf); expect(table.roles).toMatchObject({ Table: 2, TR: 12, TH: 7 });
  });
  test("a description and a label written by a person pass the checks", async () => {
    const pic = await build("recycling", (r) => { r.pages[0].blocks.find((b) => b.kind === "Figure")!.alt = "Three bins"; }); expect(pic.out.checks.find((c) => c.id === "pictures")!.state).toBe("person"); expect((await readBack(pic.out.pdf)).alts).toContain("Three bins"); expect(pic.out.said.map((s) => s.say)).toContain("Graphic, Three bins");
    const field = await build("dog", (r) => { r.pages[0].blocks.find((b) => b.kind === "Field" && !b.alt)!.alt = "License number, office use"; }); expect(field.out.checks.find((c) => c.id === "fields")!.state).toBe("pass"); expect(field.out.said.some((s) => s.say === "License number, office use, edit")).toBe(true);
  });
  test("it is read aloud in order, with each figure beside its heading", async () => {
    const { out } = await build("budget"), say = out.said.map((s) => s.say); expect(say[0]).toBe("Heading level 1, Budget summary for 2027"); expect(say).toContain("Table with 4 columns and 7 rows"); expect(say.some((s) => s.includes("Library") && s.includes("2027: $232,400"))).toBe(true);
  });
  test("a heading that skips a level fails, and so does a table with no headings", async () => {
    const heads = await build("budget", (r) => { r.pages[0].blocks.filter((b) => b.kind === "H2")[0].kind = "H4"; for (const b of r.pages[0].blocks) b.rows?.flat().forEach((c) => { c.head = false; }); });
    expect(heads.out.checks.filter((c) => c.state === "fail").map((c) => c.id)).toEqual(["headings", "tables"]);
  });
  test("a page marked as decoration is not read", async () => { const { out } = await build("planning", (r) => { r.pages[0].blocks.at(-1)!.kind = "Skip"; }); expect(out.said.map((s) => s.say).join(" ")).not.toContain("8:15"); expect(out.checks.find((c) => c.id === "all")!.state).toBe("pass"); });
});

test("words read from a scan go behind the picture and line up", async () => {
  const words = [["Water", 60, 80, 130, 100, 0], ["main", 136, 80, 190, 100, 0], ["Falls", 60, 140, 95, 152, 1], ["Road", 100, 140, 135, 152, 1], ["between", 60, 160, 112, 172, 2], ["Mill", 118, 160, 142, 172, 2], ["Street", 148, 160, 184, 172, 2]].map(([text, x0, y0, x1, y1, line]) => ({ text: text as string, x0: x0 as number, y0: y0 as number, x1: x1 as number, y1: y1 as number, line: line as number, sure: 90 }));
  const o = await wordsJob(await paper("water"), [{ page: 0, words }]), again = await readJob(o.pdf, "auto"); expect(again.pages[0].scan).toBe(false); const got = unpack(again.pages[0].drawn).pieces.filter((p) => p.text.trim());
  expect(got.map((p) => p.text.trim())).toEqual(words.map((w) => w.text)); got.forEach((g, i) => { expect(Math.abs(g.x0 - words[i].x0), words[i].text).toBeLessThan(2); expect(Math.abs(g.x1 - words[i].x1), words[i].text).toBeLessThan(6); expect(Math.abs((g.y0 + g.y1) / 2 - (words[i].y0 + words[i].y1) / 2), words[i].text).toBeLessThan(5); });
});
test("a page is kept small and comes back the same", async () => { const { openPdf } = await import("../../src/engine/open"), { readPage } = await import("../../src/engine/page"), p = readPage(await openPdf(await paper("building")), 0), q = unpack(pack(p)); expect(q.pieces.map((x) => x.text)).toEqual(p.pieces.map((x) => (x.kind === "text" ? x.text : ""))); expect(q.spots.map((s) => [s.id, s.kind, s.type])).toEqual(p.spots.map((s) => [s.id, s.kind, s.type])); });

describe("files we can't take", () => {
  const no = (b: Uint8Array) => readJob(b, "auto").then(() => "taken", (e: Error) => e.message);
  test("not a PDF, broken, too long, or locked", async () => {
    expect(await no(new TextEncoder().encode("hello"))).toContain("not a PDF"); expect(await no(new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"))).toMatch(/broken|no pages/);
    const { PDFDocument } = await import("@cantoo/pdf-lib"), long = await PDFDocument.create(); for (let i = 0; i < 401; i++) long.addPage(); expect(await no(await long.save())).toContain("401 pages");
    const locked = await PDFDocument.create(); locked.addPage(); locked.encrypt({ userPassword: "x", ownerPassword: "y" }); expect(await no(await locked.save())).toContain("password");
  });
  test("a form that only says Please wait", async () => { const { PDFDocument, PDFName, PDFString } = await import("@cantoo/pdf-lib"), d = await PDFDocument.load(await draw((x) => { x.text("Please wait... If this message is not eventually replaced"); })); d.catalog.set(PDFName.of("AcroForm"), d.context.obj({ Fields: [], XFA: PDFString.of("x") })); expect(await no(await d.save())).toContain("Adobe Reader"); });
});
const everyKind: Kind[] = ["H1", "H2", "H3", "H4", "H5", "H6", "P", "List", "Table", "Figure", "Skip"];
test.each(everyKind)("a block tagged as %s comes out as that tag", async (kind) => {
  const { edit } = await import("../../src/engine/edit"), bytes = await paper("planning"), r = await readJob(bytes, "auto"), b = r.pages[0].blocks[3]; let blocks = edit(r.pages[0].blocks, unpack(r.pages[0].drawn), { do: "kind", id: b.id, kind }); if (kind === "Figure") blocks = edit(blocks, unpack(r.pages[0].drawn), { do: "alt", id: b.id, alt: "Words" });
  const o = await buildJob(bytes, { do: "build", title: "T", lang: "en-US", pages: [{ ...r.pages[0], blocks }] }), { roles } = await readBack(o.pdf), before = r.pages[0].blocks.filter((x) => x.kind === kind).length, tag = { List: "L", Figure: "Figure", Table: "Table", Skip: "" }[kind as string] ?? kind;
  if (tag) expect(roles[tag]).toBeGreaterThan(kind === "P" ? 0 : before); else expect(o.said.map((s) => s.say).join(" ")).not.toContain("drainage plan"); expect(o.lost).toEqual([]);
});

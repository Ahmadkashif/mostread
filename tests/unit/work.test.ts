import { strToU8, zipSync } from "fflate";
import { describe, expect, test } from "vitest";
import { light, linkFor, rules } from "../../src/engine/check";
import { CantEdit, edit, type Edit } from "../../src/engine/edit";
import type { Block, Kind } from "../../src/engine/layout";
import { CantCount, covered, match, nameKey, readReport } from "../../src/engine/rank";
import { bodies, type Body, exceptions, hint, rule } from "../../src/engine/rule";
import { readJob, unpack } from "../../src/engine/run";
import { paper } from "../papers";

const open = async (name: string) => { const r = await readJob(await paper(name), "auto"), page = unpack(r.pages[0].drawn), blocks = r.pages[0].blocks; return { blocks, page, by: (t: string) => blocks.find((b) => b.text.startsWith(t) || b.alt === t)!, run: (e: Edit, b = blocks) => edit(b, page, e) }; };
const all = (b: Block[]) => b.flatMap((x) => (x.rows ? x.rows.flat().flatMap((c) => c.items) : x.list ? x.list.flatMap((l) => [...l.label, ...l.body]) : x.items)).sort((a, z) => a - z);

describe("changing a page", () => {
  test("no change loses or doubles a piece, and the old page stays as it was", async () => {
    const { blocks, page } = await open("budget"), was = JSON.stringify(blocks), want = all(blocks);
    for (const b of blocks) for (const kind of ["H1", "H2", "H3", "H4", "H5", "H6", "P", "List", "Table", "Figure", "Skip"] as Kind[]) { const next = edit(blocks, page, { do: "kind", id: b.id, kind }); expect(all(next), `${b.text.slice(0, 20)} as ${kind}`).toEqual(want); expect(next.find((x) => x.id === b.id)!.kind).toBe(kind); }
    for (const b of blocks.slice(0, -1)) expect(all(edit(blocks, page, { do: "join", id: b.id }))).toEqual(want); for (const b of blocks.filter((x) => x.kind === "List")) expect(all(edit(blocks, page, { do: "split", id: b.id, after: 1 }))).toEqual(want); expect(JSON.stringify(blocks)).toBe(was);
  });
  test("move, description, split, join and heading cells", async () => {
    const { blocks, run, by } = await open("budget"), list = by("• The library"), table = blocks.find((b) => b.rows)!;
    expect(run({ do: "move", id: blocks[0].id, to: 2 }).map((b) => b.id).slice(0, 3)).toEqual([blocks[1].id, blocks[2].id, blocks[0].id]); expect(run({ do: "move", id: blocks[0].id, to: 999 }).at(-1)!.id).toBe(blocks[0].id);
    expect(run({ do: "alt", id: table.id, alt: "  Spending  " }).find((b) => b.id === table.id)!.alt).toBe("Spending");
    const two = run({ do: "split", id: list.id, after: 1 }); expect(two).toHaveLength(blocks.length + 1); const i = two.findIndex((b) => b.id === list.id); expect([two[i].list!.length, two[i + 1].list!.length]).toEqual([1, 2]); expect(new Set(two.map((b) => b.id)).size).toBe(two.length);
    const one = edit(two, (await open("budget")).page, { do: "join", id: list.id }); expect(one.find((b) => b.id === list.id)!.list).toHaveLength(3);
    const heads = run({ do: "heads", id: table.id, rows: 1, cols: 1 }).find((b) => b.id === table.id)!.rows!; expect(heads.map((r) => r.map((c) => +c.head).join("")).slice(0, 3)).toEqual(["1111", "1000", "1000"]);
  });
  test("what can't be done is refused in words", async () => {
    const form = await open("building"), field = form.blocks.find((b) => b.kind === "Field")!, b = await open("budget"), table = b.blocks.find((x) => x.rows)!;
    for (const e of [{ do: "kind", id: field.id, kind: "H1" }, { do: "join", id: field.id }, { do: "kind", id: form.blocks[0].id, kind: "Field" }, { do: "alt", id: "9-9", alt: "" }] as Edit[]) expect(() => form.run(e), JSON.stringify(e)).toThrow(CantEdit);
    for (const e of [{ do: "split", id: table.id, after: 1 }, { do: "split", id: b.blocks[0].id, after: 1 }, { do: "join", id: b.blocks.at(-1)!.id }, { do: "heads", id: b.blocks[0].id, rows: 1, cols: 0 }] as Edit[]) expect(() => b.run(e), JSON.stringify(e)).toThrow(CantEdit);
  });
});

const xlsx = (rows: (string | number)[][]) => zipSync({ "xl/workbook.xml": strToU8("<x/>"), "xl/sharedStrings.xml": strToU8(`<sst>${rows.flat().filter((c) => typeof c === "string").map((c) => `<si><t>${c}</t></si>`).join("")}</sst>`), "xl/worksheets/sheet1.xml": strToU8((() => { let s = 0; return `<worksheet><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => { const ref = `${"ABC"[x]}${y + 1}`; return typeof c === "string" ? `<c r="${ref}" t="s"><v>${s++}</v></c>` : `<c r="${ref}"><v>${c}</v></c>`; }).join("")}</row>`).join("")}</sheetData></worksheet>`; })()) });
describe("download reports, one ordinary file of each kind", () => {
  const want = [{ path: "/files/permit.pdf", count: 1284 }, { path: "/files/bins.pdf", count: 90 }];
  test("Google Analytics export", () => { const r = readReport(strToU8('# ----------------------------------------\n# Events: File name\n# Start date: 20261101\n# End date: 20261130\n# ----------------------------------------\nFile name,Event count,Total users,Event count per active user\n,1374,700,1.9\n/files/permit.pdf,1284,611,2.1\n/files/bins.pdf,90,70,1.3\n')); expect(r).toMatchObject({ kind: "table", from: "Event count", rows: want }); });
  test("CSV with quoted numbers", () => expect(readReport(strToU8('Page,Downloads\r\n"/files/permit.pdf","1,284"\r\n/files/bins.pdf,90\r\n')).rows).toEqual(want));
  test("semicolons and tabs", () => { for (const s of [";", "\t"]) expect(readReport(strToU8(`File${s}Hits\n/files/permit.pdf${s}1284\n/files/bins.pdf${s}90`)).rows).toEqual(want); });
  test("Excel", () => expect(readReport(xlsx([["File", "Users", "Downloads"], ["/files/permit.pdf", 611, 1284], ["/files/bins.pdf", 70, 90]]))).toMatchObject({ from: "Downloads", rows: want }));
  test("web server log: robots, errors and parts of one download are not counted", () => {
    const line = (ip: string, time: string, path: string, code = 200, agent = "Mozilla/5.0 (Windows NT 10.0)") => `${ip} - - [30/Nov/2026:${time} +0000] "GET ${path} HTTP/1.1" ${code} 5120 "-" "${agent}"`;
    const r = readReport(strToU8([line("10.0.0.1", "10:00:00", "/a.pdf"), line("10.0.0.2", "10:01:00", "/a.pdf?x=1"), line("10.0.0.3", "10:02:00", "/a.pdf", 200, "Googlebot/2.1"), line("10.0.0.4", "10:02:00", "/a.pdf", 404), line("10.0.0.5", "10:03:00", "/b.pdf", 206), line("10.0.0.5", "10:03:02", "/b.pdf", 206), line("10.0.0.1", "10:00:00", "/index.html")].join("\n")));
    expect(r).toMatchObject({ kind: "log", skipped: 2, rows: [{ path: "/a.pdf", count: 2 }, { path: "/b.pdf", count: 1 }] });
  });
  test("refused with a reason", () => { for (const [t, m] of [["a,b\n1,2", "No PDF names"], ["file\na.pdf\nb.pdf", "no column with counts"], ['10.0.0.1 - - [30/Nov/2026:10:00:00 +0000] "GET / HTTP/1.1" 200 5 "-" "x"', "no PDF downloads"]]) { expect(() => readReport(strToU8(t))).toThrow(CantCount); expect(() => readReport(strToU8(t))).toThrow(m); } });
  test("names are matched, and what has no match is given back", () => {
    expect(nameKey("https://x.example/f/Dog%20License_Form.PDF?v=2")).toBe(nameKey("dog-license-form.pdf"));
    const m = match([{ id: "1", name: "Permit.pdf" }, { id: "2", name: "unknown.pdf" }], [{ path: "/new/permit.pdf", count: 5 }, { path: "/old/permit.pdf", count: 2 }, { path: "/hours.pdf", count: 3 }]);
    expect(m).toEqual({ docs: [{ id: "1", count: 7, paths: ["/new/permit.pdf", "/old/permit.pdf"] }, { id: "2", count: null, paths: [] }], missing: [{ path: "/hours.pdf", count: 3 }], total: 10 }); expect(covered([7, 3], 10)).toEqual([0.7, 1]);
  });
});

describe("the rule", () => {
  const doc = { name: "notes.pdf", paths: [], count: 5, reported: true, fields: 0, made: null };
  test.each([["large", "2027-04-26"], ["small", "2028-04-26"], ["special", "2028-04-26"]] as [Body, string][])("%s has its own date", (b, date) => { expect(bodies[b].date).toBe(date); expect(hint({ ...doc, name: "archive.pdf", made: date }, b)).toMatchObject({ pile: "fix" }); expect(hint({ ...doc, name: "archive.pdf", made: "2027-04-25" }, b).pile).toBe("look"); });
  test("each hint, and it is never an exception by itself", () => {
    expect(hint({ ...doc, fields: 2 }, "small")).toMatchObject({ pile: "fix", why: expect.stringContaining("form") }); expect(hint({ ...doc, name: "dog_license.pdf" }, "small").pile).toBe("fix"); expect(hint({ ...doc, paths: ["/Archive/x.pdf"] }, "small").pile).toBe("look");
    expect(hint({ ...doc, count: null }, "small").pile).toBe("down"); expect(hint({ ...doc, count: null, reported: false }, "small").pile).toBe("fix"); expect(hint({ ...doc, name: "minutes-2014.pdf" }, "small").pile).toBe("look"); expect(hint({ ...doc, name: "minutes-2026.pdf" }, "small").pile).toBe("fix"); expect(hint(doc, "small").pile).toBe("fix");
  });
  test("every exception has its section, words and questions", () => { for (const e of Object.values(exceptions)) { expect(e.section).toMatch(/^35\./); expect(e.words.length).toBeGreaterThan(80); expect(e.ask.length).toBeGreaterThan(1); } expect(exceptions.archived.ask).toHaveLength(4); expect(rule.read).toBe("2026-12-31"); });
});
test("contrast and links to the standard", () => { expect(light("1:0")).toBe(0); expect(light("3:1 1 1")).toBeCloseTo(1); expect(light("4:0 0 0 1")).toBe(0); for (const r of rules) expect(linkFor(r.wcag)).not.toContain("undefined"); });

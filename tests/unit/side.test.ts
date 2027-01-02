import { describe, expect, test } from "vitest";
import { edit } from "../../src/engine/edit";
import { DOUBT } from "../../src/engine/layout";
import { buildJob, readJob, unpack, wordsJob } from "../../src/engine/run";
import { sizesOf } from "../../src/engine/scan";
import { paper } from "../papers";
import { columns, side, tables, unclear } from "../side";

const read = async (s: Parameters<typeof side>[0]) => { const bytes = await side(s), r = await readJob(bytes, "auto"); return { bytes, r, blocks: r.pages[0].blocks }; };

describe("words side by side at the same height", () => {
  test.each(columns)("columns of text are read one after the other: $name", async (s) => {
    const { blocks } = await read(s), said = blocks.map((b) => b.text).join(" "); expect(blocks.map((b) => b.kind)).not.toContain("Table");
    const down = s.cols[0].map((_, k) => s.cols.flatMap((r) => (r[k] ? [r[k]] : [])).join(" ")).join(" "); expect(said).toContain(down);
  });
  test.each(tables)("a table without lines stays a table: $name", async (s) => {
    const { blocks } = await read(s), t = blocks.filter((b) => b.kind === "Table"); expect(t).toHaveLength(1); expect(t[0].rows!).toHaveLength(s.cols.length); expect(t[0].rows!.every((r) => r.length === s.cols[0].length)).toBe(true);
  });
  test.each(tables.filter((s) => s.name !== "both sides wrap, row by row"))("and its first row still holds the headings: $name", async (s) => { const { blocks } = await read(s); expect(blocks.find((b) => b.rows)!.rows![0].every((c) => c.head)).toBe(true); });
  test.each(unclear)("a page nobody can be sure about stops at the check, and the person's answer is carried out: $name", async (s) => {
    const { bytes, r, blocks } = await read(s), t = blocks.find((b) => b.kind === "Table")!, page = unpack(r.pages[0].drawn), build = (b: typeof blocks) => buildJob(bytes, { do: "build", title: r.title, lang: r.lang, pages: [{ ...r.pages[0], blocks: b }] });
    expect(t.why).toBe(DOUBT); expect((await build(blocks)).checks.find((c) => c.id === "tables")).toMatchObject({ state: "fail", found: "1 of 1 table without heading cells", pages: [0] });
    const yes = await build(edit(blocks, page, { do: "heads", id: t.id, rows: 0, cols: 1 })); expect(yes.checks.find((c) => c.id === "tables")!.state).toBe("pass");
    const text = edit(blocks, page, { do: "kind", id: t.id, kind: "P" }), at = text.findIndex((b) => b.id === t.id); expect(text.slice(at, at + 2).map((b) => b.text)).toEqual([0, 1].map((k) => s.cols.map((x) => x[k]).join(" "))); expect(new Set(text.map((b) => b.id)).size).toBe(text.length);
    const no = await build(text); expect(no.lost).toEqual([]); expect(no.checks.find((c) => c.id === "tables")!.state).toBe("none");
  });
});

describe("a scan", () => {
  /** The places a reader of pictures gives: each word is only as tall as its own letters. */
  const words = (lines: string[], step: number, size = 15) => lines.flatMap((t, line) => { let x = 62; const base = 200 + line * step; return t.split(" ").map((text) => { const w = text.length * size * 0.5, up = /[^acegmnopqrsuvwxyz.,]/.test(text) ? 0.72 : 0.53, down = /[gjpqy]/.test(text) ? 0.21 : /,/.test(text) ? 0.13 : 0, o = { text, x0: x, x1: x + w, y0: base - up * size, y1: base + down * size, line, sure: 92 }; x += w + size * 0.3; return o; }); });
  const lines = ["Thursday, May 20, from 8 in the morning until 4 in the", "afternoon.", "Birch Street, Hill Street and the school."];
  test.each([20, 28])("one sentence is one part, with lines %i points apart", async (step) => {
    const o = await wordsJob(await paper("water"), [{ page: 0, words: words(lines, step) }]); expect(o.pages[0].blocks.map((b) => b.text)).toEqual([`${lines[0]} ${lines[1]}`, lines[2]]);
  });
  test("lines of one size get one size, and a title keeps its own", () => { const by = (w: ReturnType<typeof words>) => [...new Set(w.map((x) => x.line))].map((l) => w.filter((x) => x.line === l)), s = sizesOf([...by(words(["Water off"], 20, 26)), ...by(words(["sun", "Apply by Friday,", "or come over"], 20))]); expect(s[0]).toBeCloseTo(26, 0); expect(new Set(s.slice(1)).size).toBe(1); });
});

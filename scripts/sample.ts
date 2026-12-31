// Makes the sample town once: draws its PDFs, reads them with the real engine, and saves the result, so a visitor's sample opens at once.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { edit } from "../src/engine/edit.ts";
import { buildJob, readJob, unpack } from "../src/engine/run.ts";
import type { Block } from "../src/engine/layout.ts";
import { papers } from "./town.ts";

const dir = join(import.meta.dirname, "../src/product/sample"); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
/** Puts each spoken line at its place on the page. A list says how long it is, then its items. */
function reading(blocks: Block[], said: string[]) {
  const out: { say: string; kind: string; box: Block["box"] }[] = []; let i = 0;
  for (const b of blocks) { const n = b.kind === "List" ? 1 + b.list!.length : 1; for (let k = 0; k < n; k++) out.push({ say: said[i++], kind: b.kind, box: k === 0 ? b.box : [b.box[0], b.box[1] + ((b.box[3] - b.box[1]) * (k - 1)) / (n - 1), b.box[2], b.box[1] + ((b.box[3] - b.box[1]) * k) / (n - 1)] }); }
  if (i !== said.length) throw new Error("The spoken lines don't match the page"); return out;
}
const out = []; let scene;
for (const [name, draw, count] of papers) {
  const pdf = await draw(), read = await readJob(pdf, "auto"), { pages, ...rest } = read; writeFileSync(join(dir, name), pdf);
  const first = pages[0].blocks.map((b) => b.text).join(" ");
  if (name.startsWith("recycling")) {
    const page = unpack(pages[0].drawn), pic = pages[0].blocks.find((b) => b.kind === "Figure")!, alt = "Three wheeled bins at the curb: blue for recycling, green for yard waste, gray for trash.", blocks = edit(pages[0].blocks, page, { do: "alt", id: pic.id, alt }), made = await buildJob(pdf, { do: "build", title: read.title, lang: read.lang, pages: [{ ...pages[0], blocks }] });
    // What a program that ignores the page gives: the words in the order they were saved.
    type Raw = { say: string; box: [number, number, number, number] }; const raw: Raw[] = []; let base = 0;
    for (const x of page.pieces) { if (!x.text.trim()) continue; const last = raw.at(-1); if (last && Math.abs(base - x.base) < 2) { last.say += x.text; last.box = [Math.min(last.box[0], x.x0), Math.min(last.box[1], x.y0), Math.max(last.box[2], x.x1), Math.max(last.box[3], x.y1)]; } else raw.push({ say: x.text, box: [x.x0, x.y0, x.x1, x.y1] }); base = x.base; }
    scene = { width: pages[0].width, height: pages[0].height, raw, read: reading(blocks, made.said.map((s) => s.say)) };
  }
  let done; if (name.startsWith("select-board")) { const m = await buildJob(pdf, { do: "build", title: read.title, lang: read.lang, pages }); done = { checks: m.checks, said: m.said }; writeFileSync(join(dir, `approved-${name}`), m.pdf); }
  out.push({ name, count, read: { ...rest, pages }, done }); console.log(name, pages.length, "pages,", pages.flatMap((p) => p.blocks).length, "blocks", first.slice(0, 30));
}
writeFileSync(join(dir, "town.json.gz"), gzipSync(JSON.stringify(out), { level: 9 })); writeFileSync(join(dir, "../../client/scene.json"), JSON.stringify(scene) + "\n");
writeFileSync(join(dir, "../../client/ranks.json"), JSON.stringify(papers.filter((p) => p[2]).map((p) => ({ name: p[0], count: p[2] })).sort((a, b) => b.count - a.count)) + "\n");

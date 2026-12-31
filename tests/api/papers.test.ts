import { strFromU8, unzipSync, zipSync } from "fflate";
import { expect, test } from "vitest";
import { edit } from "@/engine/edit";
import { exceptions } from "@/engine/rule";
import { settled } from "@/product/papers";
import { db } from "@/server/db";
import { paper, readBack } from "../papers";
import { Browser, type Person, signUp, upload } from "./helpers";
import { addPaper } from "./isolation-cases";

const bytes = async (p: Browser, url: string) => { const r = await p.get(url); expect([url, r.status]).toEqual([url, 200]); return new Uint8Array(await r.arrayBuffer()); };
/** Text without its spaces: a line that wraps in the PDF has no space at its end. */
const tight = (t: string) => t.replace(/\s/g, "");
const say = async (r: Response) => [r.status, (await r.json()).error];
type Block = { id: string; kind: string; text: string; alt?: string };
const blocks = async (p: Person, id: string) => (await p.ok("GET", `/api/papers/${id}`)).pages[0].blocks as Block[];
const yes = { order: true, pictures: true, reasons: {} };

test("a document from upload to an approved file that never changes", async () => {
  const p = await signUp(), id = await addPaper(p, "recycling-guide.pdf", "recycling"), url = `/api/papers/${id}`, pic = (await blocks(p, id)).find((b) => b.kind === "Figure")!;
  expect(await say(await p.get(`${url}/pdf`))).toEqual([409, expect.stringContaining("Run the checks")]);
  const { checks } = await p.ok("POST", `${url}/build`); expect(checks.filter((c: { state: string }) => c.state === "fail").map((c: { id: string }) => c.id)).toEqual(["pictures"]);
  expect((await p.post(`${url}/approve`, { ...yes, reasons: { pictures: "No time for this one" } })).status, "a reason can't replace a description").toBe(409);
  await p.ok("POST", `${url}/edit`, { page: 0, edit: { do: "alt", id: pic.id, alt: "Three bins at the curb" } });
  expect((await p.post(`${url}/approve`, { ...yes, order: false })).status).toBe(400); expect((await p.post(`${url}/approve`, { ...yes, pictures: false })).status).toBe(400);
  await p.ok("POST", `${url}/approve`, yes); const done = await bytes(p, `${url}/pdf`), read = await readBack(done), was = await readBack(await bytes(p, `${url}/pdf?original`));
  expect(read.alts).toContain("Three bins at the curb"); expect(read.text.replace(/\s/g, "").split("").sort()).toEqual(was.text.replace(/\s/g, "").split("").sort()); expect(read).toMatchObject({ title: "What goes in the recycling bin", lang: "en-US" });
  for (const [m, path, body] of [["PATCH", "", { title: "x" }], ["POST", "/edit", { page: 0, edit: { do: "alt", id: pic.id, alt: "x" } }], ["POST", "/undo", {}], ["POST", "/build", {}], ["POST", "/again", { from: "fresh" }], ["POST", "/approve", yes]] as const) expect([path, (await p.call(m, url + path, body)).status]).toEqual([path, 409]);
  expect(await bytes(p, `${url}/pdf`)).toEqual(done);
  await p.ok("DELETE", `${url}/approve`); await p.ok("PATCH", url, { title: "Bins" }); await p.ok("POST", `${url}/approve`, yes); expect((await readBack(await bytes(p, `${url}/pdf`))).title).toBe("Bins");
  await p.ok("DELETE", url); expect((await p.get(url)).status).toBe(404); expect(db().prepare("select count(*) n from file where workspace_id = ?").get(p.ws)).toEqual({ n: 0 });
});

test("every kind of change is saved and can be undone, newest first", async () => {
  const p = await signUp(), id = await addPaper(p, "budget.pdf", "budget"), url = `/api/papers/${id}`, first = await blocks(p, id), table = first.find((b) => b.kind === "Table")!, list = first.find((b) => b.kind === "List")!, text = first.find((b) => b.kind === "P")!;
  const all: Parameters<typeof edit>[2][] = [{ do: "kind", id: text.id, kind: "H2" }, { do: "move", id: text.id, to: 0 }, { do: "alt", id: table.id, alt: "Spending" }, { do: "heads", id: table.id, rows: 1, cols: 1 }, { do: "split", id: list.id, after: 1 }, { do: "join", id: list.id }], seen = [JSON.stringify(first)];
  expect((await p.ok("GET", `${url}/lines?page=0&block=${list.id}`)).lines.length).toBeGreaterThan(1);
  for (const e of all) { await p.ok("POST", `${url}/edit`, { page: 0, edit: e }); const now = JSON.stringify(await blocks(p, id)); expect(now, e.do).not.toBe(seen.at(-1)); seen.push(now); }
  for (let i = all.length - 1; i >= 0; i--) { expect((await p.ok("POST", `${url}/undo`)).left).toBe(i); expect(JSON.stringify(await blocks(p, id)), `undo ${all[i].do}`).toBe(seen[i]); }
  expect((await p.post(`${url}/undo`)).status).toBe(409); expect((await p.post(`${url}/edit`, { page: 9, edit: all[0] })).status).toBe(404); expect((await p.post(`${url}/edit`, { page: 0, edit: { do: "kind", id: text.id, kind: "H9" } })).status).toBe(400);
  await p.ok("POST", `${url}/edit`, { page: 0, edit: all[0] }); await p.ok("POST", `${url}/again`, { from: "fresh" }); expect(JSON.stringify(await blocks(p, id))).toBe(seen[0]); expect(await say(await p.post(`${url}/again`, { from: "tags" }))).toEqual([409, expect.stringContaining("no tags")]);
});

test("a ZIP, two files with one name, and files that can't be read", async () => {
  const p = await signUp(), one = new Uint8Array(await paper("aviso")), o = await p.ok("POST", "/api/papers", upload("site.zip", zipSync({ "a/notice.pdf": one, "b/notice.pdf": one, "a/readme.txt": new Uint8Array(3), "bad.pdf": new TextEncoder().encode("%PDF-1.4 nothing") })));
  expect(o.papers).toHaveLength(3); expect(o.left).toEqual(["a/readme.txt: not a PDF"]); await settled();
  const { papers } = await p.ok("GET", "/api/papers"); expect(papers.map((x: { name: string; status: string }) => `${x.name} ${x.status}`)).toEqual(["bad.pdf failed", "notice.pdf ready", "notice.pdf ready"]); expect(papers[0].error).toContain("broken");
  for (const x of papers) if (x.status === "ready") { await p.ok("POST", `/api/papers/${x.id}/approve`, yes); }
  const zip = unzipSync(await bytes(p, "/api/log?as=zip")); expect(Object.keys(zip).sort()).toEqual(["PDF access log.pdf", "PDF access log.xlsx", "fixed/notice 2.pdf", "fixed/notice.pdf"]); expect((await readBack(zip["fixed/notice 2.pdf"])).roles.H1).toBe(1);
});

test("the report ranks the documents, says what is missing, and can be taken back", async () => {
  const p = await signUp(); await addPaper(p, "permit.pdf"); await addPaper(p, "bins.pdf"); const add = (t: string) => p.ok("POST", "/api/report", upload("r.csv", t));
  expect(await add("File name,Event count\n/f/bins.pdf,90\n/f/permit.pdf,10\n/f/hours.pdf,100\n")).toMatchObject({ found: 3, total: 200, from: "Event count" }); const now = async () => { const l = await p.ok("GET", "/api/papers"); return [l.papers.map((x: { name: string; count: number }) => [x.name, x.count]), l.missing.length, l.total]; };
  expect(await now()).toEqual([[["bins.pdf", 90], ["permit.pdf", 10]], 1, 200]); await add("File,Downloads\npermit.pdf,7\n"); expect(await now()).toEqual([[["permit.pdf", 7], ["bins.pdf", null]], 0, 7]);
  await p.ok("DELETE", `/api/report/${(db().prepare("select id from report where workspace_id = ? order by created_at desc, rowid desc").get(p.ws) as { id: string }).id}`); expect((await now())[2]).toBe(200); expect(await say(await p.post("/api/report", upload("x.csv", "a,b\n1,2")))).toEqual([400, expect.stringContaining("No PDF names")]); expect((await p.post("/api/report", new FormData())).status).toBe(400);
});

test("every pile and every exception: all its parts have to be true, and the log says who and why", async () => {
  const p = await signUp("Alder Mills"), id = await addPaper(p, "plan-2009.pdf"), url = `/api/papers/${id}/pile`, who = p.email.split("@")[0];
  for (const [k, e] of Object.entries(exceptions)) {
    for (let i = 0; i < e.ask.length; i++) expect((await p.post(url, { pile: "exception", exception: k, yes: e.ask.map((_, j) => i !== j), note: "It fits" })).status).toBe(400); expect((await p.post(url, { pile: "exception", exception: k, yes: e.ask.map(() => true), note: "" })).status).toBe(400);
    await p.ok("POST", url, { pile: "exception", exception: k, yes: e.ask.map(() => true), note: `Because of ${k}` }); const { text } = await readBack(await bytes(p, "/api/log?as=pdf")), flat = tight(text); for (const w of [e.name, e.section, `Because of ${k}`, who, "Alder Mills"]) expect(flat, `${k}: ${w}`).toContain(tight(w)); expect(flat).toContain(tight(e.words));
  }
  await p.ok("POST", url, { pile: "down", note: "Nobody needs it" }); expect((await readBack(await bytes(p, "/api/log"))).text.replace(/\s/g, "")).toContain("Nobodyneedsit"); await p.ok("POST", url, { pile: "fix" }); expect((await p.ok("GET", `/api/papers/${id}`)).paper).toMatchObject({ pile: "fix", exception: null, exception_note: "" });
});

test("the log is a tagged PDF and an Excel file with the reasons", async () => {
  const p = await signUp("Alder Mills"), id = await addPaper(p, "minutes.pdf", "planning"), url = `/api/papers/${id}`, { checks } = await p.ok("POST", `${url}/build`), fails = checks.filter((c: { state: string }) => c.state === "fail").map((c: { id: string }) => c.id) as string[];
  await p.ok("POST", `${url}/edit`, { page: 0, edit: { do: "kind", id: (await blocks(p, id))[0].id, kind: "H3" } }); expect((await p.post(`${url}/approve`, yes)).status, "a skipped heading level needs a reason").toBe(409); await p.ok("POST", `${url}/approve`, { ...yes, reasons: Object.fromEntries([...fails, "headings"].map((k) => [k, "=The old file has it <so> & we keep it"])) });
  await p.ok("POST", "/api/report", upload("r.csv", "File,Downloads\nminutes.pdf,5\n/x/hours.pdf,3\n"));
  const log = await readBack(await bytes(p, "/api/log?as=pdf")); expect(log.roles).toMatchObject({ H1: 1 }); expect(log.roles.TH).toBeGreaterThan(4); expect(log).toMatchObject({ title: "PDF access log, Alder Mills", lang: "en-US" }); for (const w of ["minutes.pdf", "hours.pdf", "we keep it", "not a certificate"]) expect(tight(log.text)).toContain(tight(w));
  const x = unzipSync(await bytes(p, "/api/log?as=xlsx")), sheet = (n: number) => strFromU8(x[`xl/worksheets/sheet${n}.xml`]); expect(sheet(1)).toContain("minutes.pdf"); expect(sheet(2)).toContain("=The old file has it &lt;so&gt; &amp; we keep it"); expect(sheet(2)).not.toContain("<f>"); expect(sheet(3)).toContain("/x/hours.pdf");
});

test("a scan is approved only after its words are read", async () => {
  const p = await signUp(), id = await addPaper(p, "water.pdf", "water"), url = `/api/papers/${id}`; expect((await p.ok("GET", url)).pages[0].scan).toBe(true); expect((await p.post(`${url}/approve`, yes)).status).toBe(409);
  const line = (t: string, y: number, n: number) => t.split(" ").map((w, i) => ({ text: w, x0: 60 + i * 60, y0: y, x1: 110 + i * 60, y1: y + 12, line: n, sure: 95 })); const words = [...line("Water main work on Mill Street", 80, 0), ...line("The water is off on Tuesday morning", 120, 1), ...line("Call us with questions at the office", 140, 2)];
  const { pages } = await p.ok("POST", `${url}/words`, { pages: [{ page: 0, words }] }); expect(pages[0].scan).toBe(false); expect((await p.post(`${url}/words`, { pages: [{ page: 7, words }] })).status).toBeGreaterThanOrEqual(400);
  await p.ok("POST", `${url}/build`); expect((await readBack(await bytes(p, `${url}/pdf`))).text.replace(/\s+/g, " ")).toContain("water");
});

test("two people making the same file at once both get it", async () => {
  const p = await signUp(), id = await addPaper(p), r = await Promise.all([p.post(`/api/papers/${id}/build`), p.post(`/api/papers/${id}/build`)]); expect(r.map((x) => x.status)).toEqual([200, 200]); expect(db().prepare("select count(*) n from file where workspace_id = ?").get(p.ws)).toEqual({ n: 2 });
});

test("the sample town fills every screen and works like a real one", async () => {
  const s = new Browser(); await s.ok("POST", "/api/sample"); const l = await s.ok("GET", "/api/papers"); expect(l.missing).toHaveLength(2); expect(l.covered).toBeCloseTo(641 / 3943); const text = (await readBack(await bytes(s, "/api/log"))).text; for (const w of ["Mae Ostrander", "Ruth Amsel", "master-plan-2009.pdf", "library-hours.pdf"]) expect(tight(text)).toContain(tight(w));
  const dog = l.papers.find((x: { name: string }) => x.name.startsWith("dog")); expect((await s.ok("POST", `/api/papers/${dog.id}/build`)).checks.find((c: { id: string }) => c.id === "fields").state).toBe("fail");
});

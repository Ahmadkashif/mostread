import { expect, test } from "vitest";
import { db } from "@/server/db";
import { proofOf, versionsOf } from "@/product/versions";
import { scoped } from "@/server/scoped";
import { join, type Person, signUp } from "./helpers";
import { addPaper } from "./isolation-cases";

const yes = { order: true, pictures: true, reasons: {} };
const bytes = async (p: Person, url: string) => { const r = await p.get(url); expect([url, r.status]).toEqual([url, 200]); return Buffer.from(await r.arrayBuffer()); };
const versions = (p: Person) => db().prepare("select id, file_id, approved_by from version where workspace_id = ? order by approved_at").all(p.ws) as { id: string; file_id: string; approved_by: string }[];
const stored = (p: Person) => db().prepare("select count(*) n, coalesce(sum(bytes), 0) bytes from file where workspace_id = ?").get(p.ws) as { n: number; bytes: number };
/** Approves, opens again, gives it a new title and approves that, by two people. */
async function twice(o: Person, m: Person) {
  const id = await addPaper(o, "notice.pdf"), url = `/api/papers/${id}`;
  await o.ok("POST", `${url}/approve`, yes);
  const first = await bytes(o, `${url}/pdf`);
  await m.ok("DELETE", `${url}/approve`);
  await m.ok("PATCH", url, { title: "New title" });
  await m.ok("POST", `${url}/approve`, yes);
  return { url, first, second: await bytes(o, `${url}/pdf`) };
}

test("the earlier approved file stays as it was, with who approved it, and counts in the storage", async () => {
  const o = await signUp(), m = await join(o), { url, first, second } = await twice(o, m), [v, ...more] = versions(o);
  expect(more).toEqual([]);
  expect(v.approved_by).toBe(o.email.split("@")[0]);
  expect(await bytes(m, `/api/versions/${v.id}`)).toEqual(first);
  expect(second).not.toEqual(first);
  expect(stored(o)).toMatchObject({ n: 3 });
  expect(stored(o).bytes).toBeGreaterThanOrEqual(first.length + second.length);
  // Opened once more: both approved files are there, before and after the next change.
  await m.ok("DELETE", `${url}/approve`);
  await m.ok("PATCH", url, { title: "Third title" });
  expect(await bytes(m, `/api/versions/${versions(o)[1].id}`)).toEqual(second);
});

test("only an owner can delete an earlier approved file, and the log says which", async () => {
  const o = await signUp(), m = await join(o), { url, second } = await twice(o, m), [v] = versions(o), res = await m.call("DELETE", `/api/versions/${v.id}`);
  expect([res.status, (await res.json()).error]).toEqual([403, expect.stringMatching(/Only an owner can delete it\. Ask person\d+\.$/)]);
  await o.ok("DELETE", `/api/versions/${v.id}`);
  expect((await o.get(`/api/versions/${v.id}`)).status).toBe(404);
  expect(await bytes(o, `${url}/pdf`)).toEqual(second);
  expect(stored(o).n).toBe(2);
  expect(db().prepare("select subject, before from audit where workspace_id = ? and action = 'version.deleted'").all(o.ws)).toEqual([{ subject: "notice.pdf", before: expect.stringMatching(/^Approved by person\d+ on \d{4}-\d\d-\d\d$/) }]);
});

test("deleting the document takes its earlier approved files along", async () => {
  const o = await signUp(), { url } = await twice(o, await join(o));
  await o.ok("DELETE", url);
  expect(versions(o)).toEqual([]);
  expect(stored(o).n).toBe(0);
});

test("the check results and the written reasons stay with the file they were given for", async () => {
  const o = await signUp(), id = await addPaper(o, "notice.pdf"), url = `/api/papers/${id}`, because = "The clerk asked for the file name";
  await o.ok("PATCH", url, { title: "notice.pdf" });
  const failed = (await o.ok("POST", `${url}/build`)).checks.filter((c: { state: string }) => c.state === "fail");
  expect(failed.map((c: { id: string }) => c.id)).toEqual(["title"]);
  await o.ok("POST", `${url}/approve`, { ...yes, reasons: { title: because } });
  await o.ok("DELETE", `${url}/approve`);
  await o.ok("PATCH", url, { title: "Notice" });
  await o.ok("POST", `${url}/approve`, yes);
  const proof = () => versionsOf(scoped(o.ws), id).map(proofOf);
  expect(proof()).toEqual([{ passed: expect.any(Number), failed: [{ name: "The file has a title and shows it", found: failed[0].found, reason: because }] }]);
  // The second approval had nothing to explain, and doesn't change the first.
  await o.ok("DELETE", `${url}/approve`);
  expect(proof().map((p) => p!.failed.map((f) => f.reason))).toEqual([[], [because]]);
  // A file from before we kept them says so, and nothing is guessed.
  db().prepare("update version set checks = null, reasons = null where workspace_id = ?").run(o.ws);
  expect(proof()).toEqual([null, null]);
});

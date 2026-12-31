import { expect, test } from "vitest";
import { askOwner } from "@/product/finished";
import { db } from "@/server/db";
import { join, type Person, signUp, upload } from "./helpers";
import { addPaper } from "./isolation-cases";

const yes = { order: true, pictures: true, reasons: {} };
const approve = (p: Person, id: string) => p.ok("POST", `/api/papers/${id}/approve`, yes);
const reopen = (p: Person, id: string) => p.ok("DELETE", `/api/papers/${id}/approve`);
const addReport = async (p: Person, file: string, name = "report.csv") => {
  await p.ok("POST", "/api/report", upload(name, `File name,Event count\n/files/${file}?v=2,40\n`));
  return (db().prepare("select id from report where workspace_id = ? order by rowid desc").get(p.ws) as { id: string }).id;
};
const files = (p: Person) => (db().prepare("select count(*) n from file where workspace_id = ?").get(p.ws) as { n: number }).n;
const refused = async (p: Person, url: string, owner: Person) => {
  const res = await p.call("DELETE", url), { error } = await res.json();
  expect([url, res.status]).toEqual([url, 403]);
  expect(error).toMatch(new RegExp(`Only an owner can delete it\\. Ask ${owner.email.split("@")[0]}\\.$`));
};

test("a member can delete a document that was never approved, and a report without an approved document", async () => {
  const o = await signUp(), m = await join(o), id = await addPaper(o, "notice.pdf"), report = await addReport(o, "notice.pdf");
  await m.ok("POST", `/api/papers/${id}/build`);
  await m.ok("DELETE", `/api/report/${report}`);
  await m.ok("DELETE", `/api/papers/${id}`);
  expect(files(o)).toBe(0);
});

test("only an owner can delete an approved document, also after it is opened again", async () => {
  const o = await signUp(), m = await join(o), id = await addPaper(o, "notice.pdf"), url = `/api/papers/${id}`;
  await approve(m, id);
  const kept = files(o);
  await refused(m, url, o);
  await reopen(m, id);
  await refused(m, url, o);
  expect(files(o)).toBe(kept);
  await o.ok("DELETE", url);
  expect(files(o)).toBe(0);
});

test("only an owner can delete a report that lists an approved document, and newer reports don't push it out", async () => {
  const o = await signUp(), m = await join(o), id = await addPaper(o, "Notice 1.pdf");
  await approve(m, id);
  const report = await addReport(m, "notice_1.pdf"), url = `/api/report/${report}`;
  await refused(m, url, o);
  for (let i = 0; i < 6; i++) await addReport(m, "other.pdf", `newer-${i}.csv`);
  const names = () => (db().prepare("select name from report where workspace_id = ? order by rowid").all(o.ws) as { name: string }[]).map((r) => r.name);
  expect(names()).toEqual(["report.csv", "newer-1.csv", "newer-2.csv", "newer-3.csv", "newer-4.csv", "newer-5.csv"]);
  await o.ok("DELETE", url);
  expect(names()).not.toContain("report.csv");
});

test("the refusal names every owner", async () => {
  const o = await signUp(), two = await join(o, "owner");
  await join(o);
  expect(askOwner({ id: o.ws })).toBe(`Only an owner can delete it. Ask ${o.email.split("@")[0]} or ${two.email.split("@")[0]}.`);
});

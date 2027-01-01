import { strFromU8, unzipSync } from "fflate";
import { afterEach, expect, test, vi } from "vitest";
import { settled } from "@/product/papers";
import { logOf } from "@/product/state";
import { db } from "@/server/db";
import { scoped } from "@/server/scoped";
import type { Workspace } from "@/server/workspace";
import { Browser, type Person, signUp, upload } from "./helpers";
import { addPaper, report } from "./isolation-cases";

afterEach(() => { vi.useRealTimers(); });
const clock = (now: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
const zone = (p: Person, name: string) => p.ok("PUT", "/api/workspace/zone", { zone: name });
const log = (p: Person) => logOf({ id: p.ws, name: "Alder Mills", data: scoped(p.ws) } as Workspace);

// In the first two the day in UTC is one ahead, and in the last one it is one behind.
test.each([["America/New_York", "2027-01-15T01:00:00Z", "2027-01-14"], ["America/Los_Angeles", "2027-01-15T01:00:00Z", "2027-01-14"], ["Asia/Tokyo", "2027-01-14T20:00:00Z", "2027-01-15"]])("%s: the log and the file names carry the day there", async (name, now, day) => {
  clock(now); const p = await signUp(); await zone(p, name);
  const id = await addPaper(p, "notice.pdf"), url = `/api/papers/${id}`, other = await addPaper(p, "old.pdf"); await settled();
  await p.ok("POST", "/api/report", upload("use.csv", report)); db().prepare("update report set created_at = ? where workspace_id = ?").run(new Date(now).toISOString(), p.ws); // the database writes this one by its own clock
  await p.ok("POST", `/api/papers/${other}/pile`, { pile: "down", note: "Nobody needs it" });
  await p.ok("POST", `${url}/approve`, { order: true, pictures: true, reasons: {} });
  const token = (await p.ok("POST", "/api/shares", { kind: "paper", id, do: "make" })).link.url.split("/s/")[1]; expect((await new Browser().post(`/api/shared/${token}`, { remark: "It reads well" })).status).toBe(200);

  const l = log(p), paper = (n: string) => l.entries.find((e) => e.name === n); expect(l).toMatchObject({ made: day, report: { on: day } });
  expect(paper("notice.pdf")).toMatchObject({ approved_at: day, pile_at: day, remark_at: day }); expect(paper("old.pdf")).toMatchObject({ pile_at: day, approved_at: null });
  const got = new Uint8Array(await (await p.get("/api/log?as=xlsx")).arrayBuffer()), sheet = strFromU8(unzipSync(got)["xl/worksheets/sheet1.xml"]); expect(sheet).toContain(`>${day}<`); expect(sheet).not.toContain(day === "2027-01-14" ? "2027-01-15" : "2027-01-14");

  await p.ok("DELETE", `${url}/approve`); const v = (db().prepare("select id from version where workspace_id = ?").get(p.ws) as { id: string }).id, file = `/api/versions/${v}`;
  expect((await p.get(file)).headers.get("content-disposition")).toContain(`approved%20${day}.pdf`); await p.ok("DELETE", file);
  expect((db().prepare("select * from audit where workspace_id = ? and action = 'version.deleted'").get(p.ws) as { before: string }).before).toContain(`on ${day}`);
});

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { ReadOut } from "../engine/run.ts";
import { record } from "../server/audit.ts";
import { db } from "../server/db.ts";
import { saveFile } from "../server/files.ts";
import type { Scoped } from "../server/scoped.ts";
import { type Paper, setPlace, store } from "./papers.ts";

const dir = join(/* turbopackIgnore: true */ process.cwd(), "src/product/sample"); type Made = { name: string; count: number; read: ReadOut; done?: { checks: unknown; said: unknown } };
let made: Made[] | undefined;
/** Fills a sample workspace. Used by "try it with sample data" and by `npm run seed`. Every name is made up. */
export async function seedSample({ id, data }: { id: string; data: Scoped }) {
  made ??= JSON.parse(gunzipSync(readFileSync(join(dir, "town.json.gz"))).toString()) as Made[];
  const MAE = "Mae Ostrander", LEV = "Lev Achterberg", at = (days: number, min = 0) => new Date(Date.now() - days * 86400_000 + min * 60_000).toISOString();
  const say = (when: string, who: string, action: string, subject: string | null, after?: string) => { record({ workspaceId: id, userId: null, userName: who }, action, subject, undefined, after); db().prepare("update audit set at = ? where id = last_insert_rowid()").run(when); };
  setPlace(data, { body: "small", contact: "Mae Ostrander, town clerk, 555-0140" });
  for (const m of made) {
    const f = await saveFile(id, null, { name: m.name, bytes: new Uint8Array(readFileSync(join(dir, m.name))) }), p = data.insert<Paper>("paper", { id: randomUUID(), name: m.name, original_id: f.id, work_id: f.id, created_at: at(9) }); store(data, p.id, m.read as never); say(at(9), LEV, "document.added", m.name);
    if (m.done) {
      const a = await saveFile(id, null, { name: m.name, bytes: new Uint8Array(readFileSync(join(dir, `approved-${m.name}`))) });
      data.update("paper", p.id, { status: "approved", pile: "fix", pile_by: MAE, pile_at: at(8), draft_id: a.id, draft_checks: m.done.checks, draft_said: m.done.said, approved_id: a.id, approved_by: MAE, approved_at: at(6), approved_checks: m.done.checks, remark: "Headings and lists work in my reader. I could jump straight to New business.", remark_by: "Ruth Amsel", remark_at: at(4) });
      for (const s of data.list<{ id: string }>("sheet", { where: { paper_id: p.id } })) data.update("sheet", s.id, { seen_by: MAE }); say(at(6), MAE, "document.approved", m.name, "10 checks passed"); say(at(4), "Ruth Amsel (by link)", "document.tried", m.name, "Headings and lists work in my reader. I could jump straight to New business.");
    }
    if (m.name.startsWith("master-plan")) { const note = "The 2021 plan replaced it. Nobody uses it to apply for anything now."; data.update("paper", p.id, { pile: "exception", exception: "preexisting", exception_note: note, pile_by: MAE, pile_at: at(5) }); say(at(5), MAE, "document.sorted", m.name, `Old document no longer in use: ${note}`); }
  }
  const rows = [...made.filter((m) => m.count).map((m) => ({ path: `/files/${m.name}`, count: m.count })), { path: "/files/library-hours.pdf", count: 154 }, { path: "/files/fee-schedule-2026.pdf", count: 61 }].sort((a, b) => b.count - a.count), total = rows.reduce((n, r) => n + r.count, 0);
  data.insert("report", { name: "file-downloads-november.csv", kind: "table", counted: "Event count", rows, total, by_name: LEV, created_at: at(8) }); say(at(8), LEV, "report.added", "file-downloads-november.csv", `${rows.length} PDFs, ${total.toLocaleString("en-US")} downloads, counted from "Event count"`);
}

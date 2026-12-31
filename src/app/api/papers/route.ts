import { addPapers, listPapers } from "@/product/papers";
import { api, form } from "@/server/api";
import { Oops } from "@/server/errors";
import { limit } from "@/server/limit";

export const GET = api(({ ws }) => { const { papers, missing, covered, total } = listPapers(ws.data); return { papers: papers.map((p) => ({ id: p.id, name: p.name, title: p.title, status: p.status, error: p.error, count: p.count })), missing, covered, total }; });
export const POST = api(async ({ ws, req }) => {
  limit(`engine:${ws.id}`, 400, 3600); const f = (await form(req)).get("file"); if (!(f instanceof File)) throw new Oops(400, "Choose a file first."); return addPapers(ws, f);
});

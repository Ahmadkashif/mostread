import { openPaper, PaperIn, removePaper, setPaper } from "@/product/papers";
import { api } from "@/server/api";

export const GET = api(({ ws, params }) => { const { paper: { workspace_id: _, original_id: _o, work_id: _w, draft_id: _d, approved_id: _a, ...paper }, pages } = openPaper(ws.data, params.id); return { paper, pages }; });
export const PATCH = api(async ({ ws, params, body }) => setPaper(ws, params.id, await body(PaperIn)));
export const DELETE = api(({ ws, params }) => removePaper(ws, params.id));

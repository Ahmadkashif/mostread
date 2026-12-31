import { linesOfBlock } from "@/product/papers";
import { api } from "@/server/api";

/** The lines of one part, to choose where to split it. */
export const GET = api(({ ws, req, params }) => { const q = new URL(req.url).searchParams; ws.data.get("paper", params.id, "That document"); return { lines: linesOfBlock(ws.data, params.id, Number(q.get("page")) || 0, q.get("block") ?? "") }; });

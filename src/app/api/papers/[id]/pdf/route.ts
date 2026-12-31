import { fixedPdf, originalPdf, type Paper } from "@/product/papers";
import { api, download } from "@/server/api";

export const GET = api(({ ws, req, params }) => {
  const p = ws.data.get<Paper>("paper", params.id, "That document"), q = new URL(req.url).searchParams, inline = q.has("view"); if (q.has("original")) return download(new Blob([originalPdf(ws.id, p)]), p.name, "application/pdf", { inline });
  const f = fixedPdf(ws.id, p); return download(new Blob([f.bytes]), f.name, "application/pdf", { inline });
});

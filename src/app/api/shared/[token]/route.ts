import { fixedPdf, type Paper, RemarkIn } from "@/product/papers";
import { download, visitor } from "@/server/api";

/** What someone who tried the document says about it. */
export const POST = visitor<Paper>("paper", async ({ visit, body }) => {
  const { remark, name, website } = await body(RemarkIn); if (website) return; // Only a program fills a field that people can't see.
  const old = visit.row.remark; visit.update({ remark, remark_by: name || "A reader", remark_at: new Date().toISOString() }); visit.record(name || "A reader", "document.tried", visit.row.name, old || undefined, remark);
});
export const GET = visitor<Paper>("paper", ({ visit }) => { const f = fixedPdf(visit.workspaceId, visit.row); return download(new Blob([f.bytes]), f.name, "application/pdf"); });

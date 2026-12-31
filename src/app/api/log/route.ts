import { fixedZip, logPdf, logSheet } from "@/product/log";
import { logOf } from "@/product/state";
import { api, download } from "@/server/api";

/** The log as Excel, as a PDF, or in a ZIP with every approved file. */
export const GET = api(async ({ ws, req }) => {
  const as = new URL(req.url).searchParams.get("as");
  if (as === "zip") return download(new Blob([await fixedZip(ws)]), "Fixed PDFs.zip", "application/zip");
  if (as === "xlsx") return download(new Blob([logSheet(logOf(ws))]), "PDF access log.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  return download(new Blob([await logPdf(logOf(ws))]), "PDF access log.pdf", "application/pdf");
});

import { addReport } from "@/product/reports";
import { api, form } from "@/server/api";
import { Oops } from "@/server/errors";

export const POST = api(async ({ ws, req }) => { const f = (await form(req)).get("file"); if (!(f instanceof File) || !f.size) throw new Oops(400, "Choose a report first."); return addReport(ws, f); });

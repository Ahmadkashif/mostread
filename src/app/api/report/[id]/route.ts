import { removeReport } from "@/product/reports";
import { api } from "@/server/api";

export const DELETE = api(({ ws, params }) => removeReport(ws, params.id));

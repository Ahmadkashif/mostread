import { removeVersion, versionPdf } from "@/product/versions";
import { api, download } from "@/server/api";

export const GET = api(({ ws, params }) => { const f = versionPdf(ws, params.id); return download(new Blob([f.bytes]), f.name, "application/pdf"); });
export const DELETE = api(({ ws, params }) => removeVersion(ws, params.id));

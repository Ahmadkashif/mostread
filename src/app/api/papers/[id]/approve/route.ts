import { approve, ApproveIn, reopen } from "@/product/papers";
import { api } from "@/server/api";

export const POST = api(async ({ ws, params, body }) => { ws.data.get("paper", params.id, "That document"); await approve(ws, params.id, await body(ApproveIn)); });
export const DELETE = api(({ ws, params }) => reopen(ws, params.id));

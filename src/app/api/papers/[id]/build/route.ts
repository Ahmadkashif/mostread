import { build } from "@/product/papers";
import { api } from "@/server/api";
import { limit } from "@/server/limit";

export const POST = api(async ({ ws, params }) => { ws.data.get("paper", params.id, "That document"); limit(`engine:${ws.id}`, 400, 3600); return build(ws, params.id); });

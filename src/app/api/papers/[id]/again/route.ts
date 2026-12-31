import { z } from "zod";
import { readAgain } from "@/product/papers";
import { api } from "@/server/api";
import { limit } from "@/server/limit";

export const POST = api(async ({ ws, params, body }) => { const { from } = await body(z.object({ from: z.enum(["tags", "fresh"]) })); limit(`engine:${ws.id}`, 400, 3600); await readAgain(ws, params.id, from); });

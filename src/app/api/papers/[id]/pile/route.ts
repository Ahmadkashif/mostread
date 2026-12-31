import { PileIn, setPile } from "@/product/papers";
import { api } from "@/server/api";

export const POST = api(async ({ ws, params, body }) => setPile(ws, params.id, await body(PileIn)));

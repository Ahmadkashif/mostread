import { giveWords, WordsIn } from "@/product/papers";
import { api } from "@/server/api";
import { limit } from "@/server/limit";

/** The words that the reader's own browser found on scanned pages. */
export const POST = api(async ({ ws, params, body }) => { ws.data.get("paper", params.id, "That document"); const g = await body(WordsIn); limit(`engine:${ws.id}`, 400, 3600); return { pages: await giveWords(ws, params.id, g) }; });

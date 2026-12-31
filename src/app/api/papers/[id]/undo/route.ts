import { undo } from "@/product/papers";
import { api } from "@/server/api";

export const POST = api(({ ws, params }) => undo(ws, params.id));

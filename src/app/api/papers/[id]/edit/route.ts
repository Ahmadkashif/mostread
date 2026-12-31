import { EditIn, editPage } from "@/product/papers";
import { api } from "@/server/api";

export const POST = api(async ({ ws, params, body }) => ({ page: editPage(ws, params.id, await body(EditIn)) }));

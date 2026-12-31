import { changePlace, PlaceIn } from "@/product/reports";
import { api } from "@/server/api";

export const PATCH = api(async ({ ws, body }) => changePlace(ws, await body(PlaceIn)));

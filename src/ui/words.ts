import type { Kind } from "@/engine/layout";
/** Takes a day, such as "2027-01-14". For a moment, ask `dayOf` which day it was first. */
export const sayDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
export const num = (n: number) => n.toLocaleString("en-US");
export const pct = (n: number) => `${n > 0 && n < 0.01 ? "under 1" : Math.round(n * 100)}%`;
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
/** One colour family for each group of parts. The short word is always beside it. */
export const family = (k: Kind) => (/^H/.test(k) ? "head" : k === "List" ? "list" : k === "Table" ? "table" : k === "Figure" ? "pic" : k === "Field" ? "field" : k === "Skip" ? "skip" : "text");
export const short: Record<Kind, string> = { H1: "Heading 1", H2: "Heading 2", H3: "Heading 3", H4: "Heading 4", H5: "Heading 5", H6: "Heading 6", P: "Text", List: "List", Table: "Table", Figure: "Picture", Field: "Field", Skip: "Not read" };

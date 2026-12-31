import { settled } from "@/product/papers";
import { paper } from "../papers";
import { type Person, upload } from "./helpers";

/** Adds one of the made-up town's PDFs and waits until it is read. */
export async function addPaper(p: Person, name = "SECRET-A.pdf", which = "aviso"): Promise<string> { const { papers } = await p.ok("POST", "/api/papers", upload(name, new Uint8Array(await paper(which)))); await settled(); return papers[0].id; }
export const report = "File name,Event count\n/files/SECRET-A.pdf,40\n/files/other.pdf,10\n";
const at = (rest: string, which?: string) => async (p: Person) => `/api/papers/${await addPaper(p, "SECRET-A.pdf", which)}${rest}`;

/**
 * One line for each address with an id in it. `make` creates the thing as its owner and returns its address.
 * The isolation test tries every method on it from another workspace. A route that is missing here fails the test.
 */
export const cases: Record<string, { make: (p: Person) => Promise<string>; change?: unknown }> = {
  "/api/papers/[id]": { make: at(""), change: { title: "stolen" } },
  "/api/papers/[id]/edit": { make: at("/edit"), change: { page: 0, edit: { do: "kind", id: "0-0", kind: "P" } } },
  "/api/papers/[id]/undo": { make: at("/undo") },
  "/api/papers/[id]/lines": { make: at("/lines?page=0&block=0-0") },
  "/api/papers/[id]/pile": { make: at("/pile"), change: { pile: "down", note: "stolen" } },
  "/api/papers/[id]/again": { make: at("/again"), change: { from: "fresh" } },
  "/api/papers/[id]/words": { make: at("/words", "water"), change: { pages: [{ page: 0, words: [] }] } },
  "/api/papers/[id]/build": { make: at("/build") },
  "/api/papers/[id]/approve": { make: at("/approve"), change: { order: true, pictures: true, reasons: {} } },
  "/api/papers/[id]/pdf": { make: at("/pdf?original") },
  "/api/versions/[id]": { make: async (p) => { const url = await at("/approve")(p); await p.ok("POST", url, { order: true, pictures: true, reasons: {} }); await p.ok("DELETE", url); const { db } = await import("@/server/db"); return `/api/versions/${(db().prepare("select id from version where workspace_id = ? order by rowid desc").get(p.ws) as { id: string }).id}`; } },
  "/api/report/[id]": { make: async (p) => { await p.ok("POST", "/api/report", upload("SECRET-A.csv", report)); const { db } = await import("@/server/db"); return `/api/report/${(db().prepare("select id from report where workspace_id = ? order by rowid desc").get(p.ws) as { id: string }).id}`; } },
};

/** Routes that do not need a workspace. Everything else must answer 401 to a stranger. */
export const open = ["/api/auth/[...all]", "/api/health", "/api/sample", "/api/billing/webhook", "/api/shared/[token]", "/api/contact"];

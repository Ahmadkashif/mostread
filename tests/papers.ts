import { draw, papers } from "../scripts/town";
export { draw };
const made = new Map<string, Promise<Uint8Array>>();
/** One of the made-up town's PDFs, drawn once. */
export const paper = (start: string) => { const p = papers.find(([n]) => n.startsWith(start))!; if (!made.has(p[0])) made.set(p[0], p[1]()); return made.get(p[0])!; };
/** The words of a PDF as another program reads them, page by page, and its tags. */
export async function readBack(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 }), pdf = await task.promise, pages: string[] = [], roles: Record<string, number> = {}, alts: string[] = [];
  type Node = { role?: string; alt?: string; children?: Node[] }; const visit = (n: Node | null) => { if (!n) return; if (n.role) roles[n.role] = (roles[n.role] ?? 0) + 1; if (n.alt) alts.push(n.alt); n.children?.forEach(visit); };
  for (let i = 1; i <= pdf.numPages; i++) { const page = await pdf.getPage(i); pages.push((await page.getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join("")); visit((await page.getStructTree()) as Node); }
  const meta = await pdf.getMetadata(), out = { pages, text: pages.join(" "), roles, alts, title: (meta.info as { Title?: string }).Title, lang: (meta.info as { Language?: string }).Language, outline: (await pdf.getOutline())?.map((o) => o.title) ?? [] }; await task.destroy(); return out;
}

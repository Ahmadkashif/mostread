import { openHere } from "./pdf-page";

export type Word = { text: string; x0: number; y0: number; x1: number; y1: number; line: number; sure: number };
/** Reads scanned pages on this device. The picture never leaves it. Calls back with real progress from 0 to 1. */
export async function readScan(url: string, pages: number[], progress: (n: number, page: number) => void): Promise<{ page: number; words: Word[] }[]> {
  const { createWorker, OEM, PSM } = await import("tesseract.js"), doc = await openHere(url), out: { page: number; words: Word[] }[] = []; let at = 0;
  const w = await createWorker("eng", OEM.LSTM_ONLY, { workerPath: "/parts/scan/worker.js", corePath: "/parts/scan", langPath: "/parts/scan", workerBlobURL: false, cacheMethod: "none", logger: (m) => { if (m.status === "recognizing text") progress((at + m.progress) / pages.length, pages[at]); } });
  try {
    await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    for (const page of pages) {
      progress(at / pages.length, page); const p = await doc.getPage(page + 1), base = p.getViewport({ scale: 1 }), scale = Math.min(300 / 72, 3600 / Math.max(base.width, base.height)), viewport = p.getViewport({ scale }), canvas = document.createElement("canvas"); canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height); await p.render({ canvas, viewport }).promise;
      await w.setParameters({ user_defined_dpi: String(Math.round(72 * scale)) });
      const { data } = await w.recognize(canvas, {}, { blocks: true, text: false }); let line = 0; const words: Word[] = [];
      for (const b of data.blocks ?? []) for (const g of b.paragraphs) for (const l of g.lines) { for (const x of l.words) if (x.text.trim()) words.push({ text: x.text.slice(0, 200), x0: x.bbox.x0 / scale, y0: x.bbox.y0 / scale, x1: x.bbox.x1 / scale, y1: x.bbox.y1 / scale, line, sure: x.confidence }); line++; }
      canvas.width = 0; out.push({ page, words }); at++;
    }
  } finally { await w.terminate(); }
  return out;
}

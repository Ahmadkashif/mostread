"use client";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

const open = new Map<string, Promise<PDFDocumentProxy>>();
/** Opens a PDF in this browser, once for each address. */
export function openHere(url: string): Promise<PDFDocumentProxy> {
  let d = open.get(url);
  if (!d) { d = (async () => { const pdf = await import("pdfjs-dist"); pdf.GlobalWorkerOptions.workerSrc = "/parts/pdf/worker.mjs"; return pdf.getDocument({ url, cMapUrl: "/parts/pdf/cmaps/", standardFontDataUrl: "/parts/pdf/standard_fonts/", wasmUrl: "/parts/pdf/wasm/", iccUrl: "/parts/pdf/iccs/" }).promise; })(); open.set(url, d); d.catch(() => open.delete(url)); }
  return d;
}
/** Draws one page to a canvas. Gives back a way to stop. */
export function drawPage(url: string, page: number, canvas: HTMLCanvasElement, scale: number) {
  let stop = () => {}, off = false;
  const done = (async () => { const p = await (await openHere(url)).getPage(page + 1); if (off) return; const viewport = p.getViewport({ scale }); canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height); const t = p.render({ canvas, viewport }); stop = () => t.cancel(); await t.promise; })();
  return { done, stop: () => { off = true; stop(); } };
}
export function PdfPage({ url, page, width, height, children }: { url: string; page: number; width: number; height: number; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [bad, setBad] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => {
    const at = box.current!; let job: ReturnType<typeof drawPage> | undefined, last = 0, gone = false; setReady(false); setBad(false);
    const run = () => { const w = at.clientWidth; if (!w || Math.abs(w - last) < 40) return; last = w; job?.stop(); const c = document.createElement("canvas"); c.setAttribute("aria-hidden", "true"); job = drawPage(url, page, c, Math.min(3, (w * Math.min(2, window.devicePixelRatio || 1)) / width)); job.done.then(() => { if (gone || w !== last) return; at.querySelector("canvas")?.remove(); at.prepend(c); setReady(true); }).catch((e: Error) => { if (!gone && !/cancel/i.test(`${e.name} ${e.message}`)) setBad(true); }); };
    const see = new ResizeObserver(run); see.observe(at); return () => { gone = true; see.disconnect(); job?.stop(); };
  }, [url, page, width]);
  return <div className="sheet" ref={box} data-ready={ready || undefined} style={{ aspectRatio: `${width} / ${height}` }}>{bad && <p className="sheet-bad" role="alert">The page can&apos;t be drawn here. Reload to try again. The parts are listed beside it.</p>}{children}</div>;
}

import { PDFCrossRefStream, PDFDocument, type PDFRef } from "@cantoo/pdf-lib";

/** A file we can't work on, in words for the person who brought it. */
export class CantRead extends Error {}
export const MAX_PAGES = 400;

export async function openPdf(bytes: Uint8Array): Promise<PDFDocument> {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  if (!head.includes("%PDF-")) throw new CantRead("This is not a PDF. Save it as a PDF first.");
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }); }
  catch (e) {
    if (!/encrypt/i.test(String(e))) throw new CantRead("This PDF is broken. Open it in the program that made it and save it again.");
    try { doc = await PDFDocument.load(bytes, { updateMetadata: false, password: "" }); }
    catch { throw new CantRead("This PDF needs a password to open. Take the password off and add it again."); }
  }
  let n = 0; try { n = doc.getPageCount(); } catch { throw new CantRead("This PDF is broken. Open it in the program that made it and save it again."); }
  if (!n) throw new CantRead("This PDF has no pages.");
  if (n > MAX_PAGES) throw new CantRead(`This PDF has ${n} pages. The limit is ${MAX_PAGES}. Split it first.`);
  return doc;
}

// The library looks through its whole list for every object it adds, which takes a minute on a long file. The list is in order, so look from the middle.
type Listed = { entries: { ref: PDFRef }[] };
(PDFCrossRefStream.prototype as unknown as { appendEntry: (this: Listed, e: { ref: PDFRef }) => void }).appendEntry = function (e) {
  const n = e.ref.objectNumber, { entries } = this; let lo = 0, hi = entries.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (entries[m].ref.objectNumber > n) hi = m; else lo = m + 1; }
  entries.splice(lo, 0, e);
};
export const savePdf = (doc: PDFDocument): Promise<Uint8Array> => doc.save({ useObjectStreams: true, updateFieldAppearances: false });

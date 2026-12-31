// Puts the parts that run in the reader's own browser where the site can serve them: drawing a PDF, and reading a scan. Nothing is loaded from other sites.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dirname, ".."), from = (p: string) => join(root, "node_modules", p), to = join(root, "public/parts");
rmSync(to, { recursive: true, force: true }); mkdirSync(join(to, "scan"), { recursive: true }); mkdirSync(join(to, "pdf"), { recursive: true });
cpSync(from("pdfjs-dist/build/pdf.worker.min.mjs"), join(to, "pdf/worker.mjs")); for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(from(`pdfjs-dist/${d}`), join(to, "pdf", d), { recursive: true });
cpSync(from("tesseract.js/dist/worker.min.js"), join(to, "scan/worker.js")); for (const f of readdirSync(from("tesseract.js-core")).filter((f) => f.endsWith("lstm.wasm.js"))) cpSync(from(`tesseract.js-core/${f}`), join(to, "scan", f));
cpSync(from("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"), join(to, "scan/eng.traineddata.gz"));

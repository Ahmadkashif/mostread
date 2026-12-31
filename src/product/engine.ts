import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { BuildOut, Facts, Job, ReadOut, SheetOut } from "../engine/run.ts";
import { env } from "../server/env.ts";
import { Oops } from "../server/errors.ts";

const MINUTES = 5, AT_ONCE = 2; let busy = 0; const waiting: (() => void)[] = [];
/** Runs the engine on one file in its own process, with a time limit and a memory limit. Two at a time. */
async function engine<T>(pdf: Uint8Array, job: Job): Promise<T & { pdf?: Uint8Array }> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go)); busy++;
  const root = join(/* turbopackIgnore: true */ env.dataDir, "tmp"); mkdirSync(root, { recursive: true, mode: 0o700 }); const dir = mkdtempSync(join(root, "job-"));
  try {
    writeFileSync(join(dir, "in.pdf"), pdf); writeFileSync(join(dir, "job.json"), JSON.stringify(job));
    const code = await new Promise<number | null>((done, fail) => {
      // The engine gets no secrets: only what node needs to start.
      const p = spawn(process.execPath, ["--max-old-space-size=1500", "--disable-warning=ExperimentalWarning", join(/* turbopackIgnore: true */ process.cwd(), "src/engine/run.ts"), dir], { env: { PATH: process.env.PATH ?? "", NODE_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"], timeout: MINUTES * 60_000, killSignal: "SIGKILL" });
      p.on("error", fail); p.on("exit", done);
    });
    if (code !== 0 || !existsSync(join(dir, "out.json"))) throw new Oops(422, "This PDF took too long or needs too much memory. Split it into smaller files and add those.");
    const out = JSON.parse(readFileSync(join(dir, "out.json"), "utf8")) as T & { cant?: string }; if (out.cant) throw new Oops(422, out.cant);
    return existsSync(join(dir, "out.pdf")) ? { ...out, pdf: new Uint8Array(readFileSync(join(dir, "out.pdf"))) } : out;
  } finally { rmSync(dir, { recursive: true, force: true }); busy--; waiting.shift()?.(); }
}
export const readPdf = (pdf: Uint8Array, from: "auto" | "tags" | "fresh") => engine<ReadOut>(pdf, { do: "read", from });
export const addWords = async (pdf: Uint8Array, pages: Extract<Job, { do: "words" }>["pages"]) => { const o = await engine<{ pages: SheetOut[]; facts: Facts }>(pdf, { do: "words", pages }); return { ...o, pdf: o.pdf! }; };
export const buildPdf = async (pdf: Uint8Array, job: Omit<Extract<Job, { do: "build" }>, "do">) => { const o = await engine<BuildOut>(pdf, { do: "build", ...job }); return { ...o, pdf: o.pdf! }; };

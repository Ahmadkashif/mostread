import type { Metadata } from "next";
import Link from "next/link";
import { Do } from "@/client/account-forms";
export const metadata: Metadata = { title: "How it works", description: "From a folder of PDFs and a download report to checked, approved files and a log." };
const steps = [
  { t: "Add the files and the report", d: "Drop in PDFs or a ZIP. Add a CSV, an Excel file or a web server log that says how often each was opened. File names are matched. PDFs that are in the report but not in your folder are listed, so nothing is missed.", pic: "add" },
  { t: "Decide what has to be fixed", d: "The most opened come first. Each has a hint: a form, an old archive, a file nobody opened. If an exception fits, you tick each part of it and say why. Your name and the date are kept.", pic: "list" },
  { t: "Correct the draft", d: "The page is on the left. Its parts are on the right in the order they will be read. Change a kind, move a part, join two, split one, set a table's heading cells, write what a picture shows. Every change can be undone.", pic: "desk" },
  { t: "Listen, check, approve", d: "Read or hear the finished file the way a screen reader gives it. The checks run on that finished file, not on our notes about it. A picture without a description or a field without a label stops the approval.", pic: "check" },
  { t: "Let someone try it", d: "Send a link to a person who uses a screen reader. They need no account. What they write is kept with the document.", pic: "try" },
  { t: "Put the file back on your site", d: "Download one file or all of them in a ZIP, with the same file names. Replace the old ones on your website yourself. Hand the log to the board as a PDF or an Excel file.", pic: "log" },
];
export default function Page() {
  return (
    <div className="how"><header><h1>From a folder of PDFs to a signed log</h1><p className="lead">One person can do this in between other work. Start with one document and stop when you like.</p></header>
      <ol>{steps.map((s) => <li key={s.t}><div><h2>{s.t}</h2><p>{s.d}</p></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/how/${s.pic}.webp`} alt="" loading="lazy" width={1100} height={650} /></li>)}</ol>
      <section className="limits"><h2>What it doesn&apos;t do</h2><ul><li>It doesn&apos;t change how a page looks. Text that is too pale stays too pale. You are told, and you fix it in the program that made the file.</li><li>It doesn&apos;t handle maths, or text that runs from right to left.</li><li>It doesn&apos;t read handwriting, or scans in languages other than English.</li><li>It doesn&apos;t take Word, Excel or slides. Save them as PDF first, or better, fix them there.</li><li>It doesn&apos;t touch your website. You upload the finished files.</li></ul></section>
      <div className="row act"><Do path="/api/sample" then="/app">Try the sample town</Do><Link href="/sign-up">Create account</Link></div></div>
  );
}

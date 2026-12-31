import type { Metadata } from "next";
import { rules } from "@/engine/check-list";
import { rule } from "@/engine/rule";
import { Scores } from "@/ui/scores";
export const metadata: Metadata = { title: "How well it reads", description: "Measured on federal PDFs against the agencies' own tags, with what it gets wrong." };
export default function Page() {
  return (
    <div className="method"><header><h1>How well it reads, and where it goes wrong</h1><p className="lead">The draft is a draft. These numbers say how much of it you should expect to correct.</p></header>
      <Scores />
      <div className="text-block"><h2>How we measured</h2><p>We took PDFs that U.S. federal agencies had tagged themselves. We hid the tags, let Mostread read the pages, and compared. Half of the files were put aside before the work began and scored once, at the end. The numbers above are from that half: 14 files that had useful tags of their own.</p><p>A heading counts only when the same words are a heading in both. Lists and tables are scored by how many of their letters are in a list or a table in both. For order, we take each two parts that follow each other in the agency&apos;s tags and count how often ours come in the same order.</p>
        <h2>The simple way</h2><p>We wrote a plain method to compare with. Text that is larger than the rest is a heading, a line that starts with a bullet is a list, lines with wide gaps are a table, and the page is read from top to bottom. If our draft didn&apos;t beat it, there would be little point.</p><p>On tables and lists it does. On headings the two are level, and on order they are the same. Agencies often tag only some of their headings, and so part of the gap is a matter of taste. Even so, expect to correct headings by hand.</p>
        <h2>What stays the same</h2><p>We drew 15 federal files and our 10 sample files before and after the tags were written. Not one dot differed. Every word was still there. If a word would be lost, the file is not made.</p>
        <h2>A second opinion</h2><p>We ran veraPDF, a free checker made by the PDF industry, on the finished files. It found nothing wrong with the headings, lists, tables or reading order that we wrote. What it still reported: fonts that were missing from the original, letters that the original gives no meaning, pictures and form fields that still wait for a person&apos;s words, and in one file a character that its font doesn&apos;t have. It also notes that we don&apos;t stamp the file as PDF/UA. That is on purpose: a stamp is a claim, and a person has to make it.</p></div>
      <section className="rules"><h2>The checks</h2><p>{rules.length} checks run on the finished file. Some a machine can settle. Others need you.</p><dl>{rules.map((r) => <div key={r.id}><dt>{r.name} <small>WCAG {r.wcag}</small></dt><dd>{r.why}</dd></div>)}</dl></section>
      <div className="text-block"><h2>The rule</h2><p>The dates, the exceptions and the standard ({rule.standard}) come from <a href={rule.sources.text.url}>28 CFR Part 35, subpart H</a> and the <a href={rule.sources.sheet.url}>Department of Justice fact sheet</a>, read on December 31, 2026. {rule.changed}</p><p>Passing every check here does not prove that a document meets the standard. A person has to read it.</p></div></div>
  );
}

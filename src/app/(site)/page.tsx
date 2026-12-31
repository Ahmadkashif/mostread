import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { Do } from "@/client/account-forms";
import { Reader } from "@/client/hero";
import { Cover, Sorter } from "@/client/home";
import { rule } from "@/engine/rule";
import { Scores } from "@/ui/scores";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return (
    <>
      <section className="hero"><div><h1>Fix the PDFs people open first</h1><p className="lead">A screen reader reads a PDF by its tags. Many have none. Give Mostread your files and your download report. It ranks them by use, drafts the tags, and checks the finished file. You correct it and sign it off.</p><div className="row act"><Do path="/api/sample" then="/app">Try the sample town</Do><Link className="button light" href="/sign-up">Create account</Link></div><p className="try-it">Press Next and follow the yellow mark. The first file starts at the bottom of the page, reads the right column before the left, and says nothing about the picture.</p></div><Reader /></section>
      <section className="first"><header><h2>A few files get most of the visits</h2><p>This is our made-up town. Your own report gives your own order. Google Analytics, your website company or a server log all work.</p></header><Cover /></section>
      <section className="sort"><header><h2>Some may not need fixing</h2><p>The federal rule lists exceptions for documents. Tick what is true of one of yours.</p></header><Sorter /></section>
      <section className="hands"><h2>What the machine does, and what you do</h2><table><thead><tr><th scope="col">Part</th><th scope="col">Mostread</th><th scope="col">You</th></tr></thead><tbody>
        <tr><th scope="row">Order</th><td>Works out columns, headers and footers</td><td>Listen once and move what is wrong</td></tr>
        <tr><th scope="row">Headings, lists, tables</th><td>Drafts them from size, weight, marks and lines</td><td>Change the ones it got wrong</td></tr>
        <tr><th scope="row">Pictures</th><td>Finds them</td><td>Write what each one shows</td></tr>
        <tr><th scope="row">Form fields</th><td>Finds the printed words beside each field</td><td>Correct the label where it can&apos;t tell</td></tr>
        <tr><th scope="row">Scans</th><td>Reads printed English in your own browser</td><td>Compare the words with the page</td></tr>
        <tr><th scope="row">The finished file</th><td>Opens it again and runs the checks</td><td>Approve it with your name</td></tr></tbody></table></section>
      <section className="proof"><div><h2>How well the draft reads</h2><p>We ran it on 14 federal PDFs that it had never seen, and compared the draft with the tags the agencies wrote. Beside it is a simple method: bigger text is a heading, and a wide gap makes a table.</p><p>It is much better at tables and lists. At headings and reading order it is about the same, so check those.</p><p><Link href="/method">How we measured</Link></p></div><Scores /></section>
      <section className="close"><h2>${product.plans[0].monthly} a month for {product.plans[0].limits.documents} documents</h2><p>First {product.trialDays} days free, {product.trial.limits.documents} documents, no card. Under the federal rule, a town of 50,000 or more has until April 26, 2027. Smaller towns and special districts have until April 26, 2028. <a href={rule.sources.sheet.url}>Fact sheet</a></p><div className="row"><Link className="button" href="/sign-up">Create account</Link><Link href="/pricing">See both plans</Link></div></section>
    </>
  );
}

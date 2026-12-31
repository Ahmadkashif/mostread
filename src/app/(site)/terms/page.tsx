import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
// DRAFT: needs a lawyer's review before launch. See STATUS.md.
export const metadata: Metadata = { title: "Terms", description: "The terms for using Mostread." };
export default function Page() {
  return (
    <div className="text"><h1>Terms</h1><p>Last changed December 31, 2026.</p>
      <h2>What you get</h2><p>Mostread ranks PDFs by use, drafts and writes their tags, runs checks on the result and keeps a log. You may use it for the body you work for or advise.</p>
      <h2>What it is not</h2><p>It is not legal advice, and not a certificate that a document or a website meets the ADA, WCAG or PDF/UA. A person at your office reads each file, approves it, and decides whether an exception applies.</p>
      <h2>Your files</h2><p>What you add stays yours. You give us permission to store and change copies of it so that the service works. Don&apos;t add files you have no right to use. Keep your originals.</p>
      <h2>Fair use</h2><p>Don&apos;t try to reach other people&apos;s data, overload the service, or use it to harass anyone.</p>
      <h2>Paying and stopping</h2><p>The trial lasts {product.trialDays} days and needs no card. Paid plans are charged each month until you cancel, and work until the end of the month you paid for. You can download everything at any time.</p>
      <h2>If something goes wrong</h2><p>We work to keep the service correct and running, but we can&apos;t promise that it never fails. As far as the law allows, we are not responsible for losses beyond what you paid us in the last 12 months.</p><p>Questions? <Link href="/contact">Write to us</Link>.</p></div>
  );
}

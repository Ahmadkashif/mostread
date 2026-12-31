import type { Metadata } from "next";
import Link from "next/link";
// DRAFT: needs a lawyer's review before launch. See STATUS.md.
export const metadata: Metadata = { title: "Privacy", description: "What Mostread stores, why, and how to delete it." };
export default function Page() {
  return (
    <div className="text"><h1>Privacy</h1><p>Last changed December 31, 2026.</p>
      <h2>What we store</h2><ul><li><strong>Your account:</strong> name, email address and a scrambled password.</li><li><strong>Your work:</strong> the PDFs you add, the fixed files, your corrections, decisions and reasons, and a record of who changed what.</li><li><strong>Your download report:</strong> only the addresses of PDFs and how often each was opened. If you add a server log, visitors&apos; internet addresses are not kept.</li><li><strong>Remarks</strong> from people you ask to try a document, with their name if they give one.</li><li><strong>Safety records:</strong> sign-in sessions with internet address and browser type, and short-lived counts that stop abuse.</li><li><strong>Messages</strong> sent through the contact form.</li></ul>
      <h2>Scans</h2><p>Scanned pages are read by your own browser. The words found are then sent to us and kept with your document.</p>
      <h2>What we use it for</h2><p>To make your files, keep your account safe, send the emails you ask for and answer you. We don&apos;t sell it, show ads, or train any model with your documents. Your PDFs are not sent to another company to be read.</p>
      <h2>Who else handles it</h2><p>The company that hosts our server, the one that sends our email, and, when you pay, Stripe, which handles your card. Card numbers never reach our server.</p>
      <h2>Cookies</h2><p>One cookie keeps you signed in. There are no tracking cookies and no outside analytics.</p>
      <h2>How long we keep it</h2><p>Until you delete it. A sample workspace is deleted after 24 hours. Backups are replaced over time.</p>
      <h2>Your choices</h2><p>You can download or delete a document, a workspace or your account yourself. For anything else, <Link href="/contact">write to us</Link>.</p></div>
  );
}

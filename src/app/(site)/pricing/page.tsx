import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { Do } from "@/client/account-forms";
import { Bill } from "@/client/bill";
export const metadata: Metadata = { title: "Pricing", description: `$${product.plans[0].monthly} a month for up to ${product.plans[0].limits.documents} documents, $${product.plans[1].monthly} for up to ${product.plans[1].limits.documents.toLocaleString("en-US")}. ${product.trialDays}-day free trial.` };
export default function Page() {
  const [a, b] = product.plans, t = product.trial, n = (x: number) => x.toLocaleString("en-US");
  return (
    <div className="pricing"><header><h1>One price, however many pages</h1><p className="lead">You pay for the number of documents you keep here. Fixing one twice costs nothing more.</p></header>
      <div className="plans">{[a, b, t].map((p) => <section key={p.id} data-id={p.id}><h2>{p.name}</h2><p className="amount">{p.monthly ? <><b>${p.monthly}</b> a month</> : <><b>$0</b> for {product.trialDays} days</>}</p><ul><li>{n(p.limits.documents)} documents</li><li>{p.limits.members} people</li><li>{p.limits.storageMb >= 1000 ? `${p.limits.storageMb / 1000} GB` : `${p.limits.storageMb} MB`} of files</li></ul></section>)}</div>
      <div className="row act"><Do path="/api/sample" then="/app">Try the sample town</Do><Link className="button light" href="/sign-up">Start free</Link></div>
      <p>Every plan has all the tools, the checks, the scan reader, the shared links and the log. No card is needed for the trial.</p>
      <Bill town={a.monthly} />
      <section className="qa"><div><h2>Can we stop after the backlog is done?</h2><p>Yes. Download everything and cancel. New agendas and minutes come every month, and they need tags too, so many offices will have a reason to stay.</p></div><div><h2>What happens when the trial ends?</h2><p>You can still open and download everything. You choose a plan to make changes.</p></div><div><h2>More than {n(b.limits.documents)}, or a purchase order?</h2><p><Link href="/contact">Write to us</Link> with the number of documents and how you pay.</p></div></section></div>
  );
}

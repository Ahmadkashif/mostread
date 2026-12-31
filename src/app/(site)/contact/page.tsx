import type { Metadata } from "next";
import { ContactForm } from "@/client/contact";
export const metadata: Metadata = { title: "Contact", description: "Write to Mostread." };
export default function Page() {
  return <div className="text narrow"><h1>Contact</h1><p>Ask about the product, a price for many documents, or a file that came out wrong. For a file, tell us the page and the part. Don&apos;t send anything private.</p><ContactForm /></div>;
}

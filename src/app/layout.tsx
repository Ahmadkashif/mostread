import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { product } from "@config";
import { env } from "@/server/env";
import "./globals.css";

const hyper = localFont({ src: "../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2", weight: "200 800", variable: "--hyper", display: "swap" });

// The public address is only known when the server runs.
export const dynamic = "force-dynamic";
const say = "Give Mostread your download report and your PDFs. It ranks them by use, drafts the tags a screen reader needs, checks the finished file and keeps the log.";
export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(env.appUrl),
  title: { default: `${product.name}: fix the PDFs people open first`, template: `%s | ${product.name}` },
  description: say,
  openGraph: { siteName: product.name, type: "website", description: say, images: [{ url: "/share.png", width: 1200, height: 630, alt: "A town's PDFs ranked by downloads, the most opened ones marked in yellow" }] },
  twitter: { card: "summary_large_image" },
});
export const viewport: Viewport = { themeColor: "#17224d" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={hyper.variable}><body>{children}</body></html>;
}

import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Oxanium } from "next/font/google";
import "./globals.css";
import { LINKS, NAME, SITE_URL } from "@/lib/site";

const font = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const digits = Oxanium({ subsets: ["latin"], variable: "--font-oxanium", weight: "500", display: "swap" });
const description = "Something is drifting out here.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: NAME,
  description,
  openGraph: { type: "website", url: SITE_URL, title: NAME, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: "An astronaut with a gold visor, drifting in dark blue space" }] },
  twitter: { card: "summary_large_image", title: NAME, description, images: ["/og.png"] },
  alternates: { canonical: "/" },
};
export const viewport: Viewport = { themeColor: "#00010a", width: "device-width", initialScale: 1, viewportFit: "cover" };

const jsonLd = { "@context": "https://schema.org", "@type": "Person", name: NAME, url: SITE_URL, sameAs: LINKS.filter((l) => l.href.startsWith("https")).map((l) => l.href) };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${font.variable} ${digits.variable}`}>
      <head><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} /></head>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { getProfile } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--font-bricolage", display: "swap" });

const profile = getProfile();
const description = `${profile.headline}. Experience, Kitchen Labs apps, hackathons, awards and volunteering.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: profile.name, template: `%s · ${profile.name}` },
  description,
  openGraph: { type: "website", url: SITE_URL, title: profile.name, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: profile.name }] },
  twitter: { card: "summary_large_image", title: profile.name, description, images: ["/og.png"] },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { themeColor: "#1B2CC1", width: "device-width", initialScale: 1 };

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: profile.name,
  url: SITE_URL,
  email: `mailto:${profile.email}`,
  jobTitle: profile.headline,
  image: `${SITE_URL}${profile.photo}`,
  address: { "@type": "PostalAddress", addressLocality: profile.location },
  alumniOf: "University of California, Berkeley",
  sameAs: [profile.links.github, profile.links.linkedin],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={bricolage.variable} data-scroll-behavior="smooth">
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

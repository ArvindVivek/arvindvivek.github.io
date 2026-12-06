import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Serif, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { getProfile } from "@/lib/content";
import Providers from "@/components/system/Providers";
import Nav from "@/components/system/Nav";
import Cursor from "@/components/system/Cursor";
import Grain from "@/components/system/Grain";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-bricolage",
  display: "swap",
});
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: "italic",
  variable: "--font-instrument",
  display: "swap",
});
const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex",
  display: "swap",
});

const profile = getProfile();
const SITE = "https://arvindvivek.github.io";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${profile.name}`, template: `%s · ${profile.name}` },
  description: profile.shortBio,
  openGraph: {
    type: "website",
    url: SITE,
    title: profile.name,
    description: profile.shortBio,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: profile.name }],
  },
  twitter: { card: "summary_large_image", title: profile.name, description: profile.shortBio, images: ["/og.png"] },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#0B0A09",
  width: "device-width",
  initialScale: 1,
};

// Runs before first paint: the home page opens in the dark (lights off) unless the visitor prefers
// reduced motion or has already scrolled past the lobby. Every other route opens with lights on.
const PRE_PAINT = `(function(){try{var d=document.documentElement;var rm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(location.pathname==='/'&&!rm&&window.scrollY<window.innerHeight*0.5){d.dataset.lights='off';}}catch(e){}})();`;

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: profile.name,
  url: SITE,
  email: `mailto:${profile.email}`,
  jobTitle: profile.headline,
  image: `${SITE}${profile.photo}`,
  address: { "@type": "PostalAddress", addressLocality: profile.location },
  alumniOf: "University of California, Berkeley",
  sameAs: [profile.links.github, profile.links.linkedin, profile.links.devpost, profile.links.kitchenlabs].filter(Boolean),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-lights="on"
      suppressHydrationWarning
      className={`${bricolage.variable} ${instrument.variable} ${plex.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      </head>
      <body>
        <a href="#main" className="sr-only-focusable fixed left-4 top-4 z-[100] rounded-full bg-ink px-4 py-2 text-wall">
          Skip to content
        </a>
        <Providers>
          <Nav />
          <main id="main">{children}</main>
          <Cursor />
          <Grain />
        </Providers>
      </body>
    </html>
  );
}

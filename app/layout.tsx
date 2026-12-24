import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Serif, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { getProfile } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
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

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${profile.name}`, template: `%s · ${profile.name}` },
  description: profile.shortBio,
  openGraph: {
    type: "website",
    url: SITE_URL,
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

// Runs before first paint, so the page never flashes the wrong mode. Mirrors initialLights() in
// lib/lights.ts (same "av-lights" sessionStorage key): the home page opens in the dark unless the
// visitor prefers reduced motion, reloaded past the lobby, or turned the lights on this session.
// Every other route opens lit unless the visitor turned the lights off this session.
const PRE_PAINT = `(function(){try{var d=document.documentElement;var s=null;try{s=sessionStorage.getItem('av-lights');}catch(e){}var rm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;var off=location.pathname==='/'?(!rm&&s!=='on'&&window.scrollY<window.innerHeight*0.5):s==='off';if(off){d.dataset.lights='off';}}catch(e){}})();`;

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

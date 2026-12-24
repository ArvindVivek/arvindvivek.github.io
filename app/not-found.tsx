import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col justify-center bg-[#1B2CC1] px-8 text-white">
      <h1 className="display text-[clamp(56px,12vw,150px)]">Page not found</h1>
      <p className="mt-6"><Link href="/" className="inline-flex h-12 items-center rounded-xl bg-white px-5 font-semibold text-night">Go to the home page</Link></p>
    </main>
  );
}

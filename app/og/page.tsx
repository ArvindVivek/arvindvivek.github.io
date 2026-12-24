// Source for public/og.png: screenshot this page at 1200x630 with `node scripts/og.mjs`. Not indexed.
import type { Metadata } from "next";
import Image from "next/image";
import { getProfile } from "@/lib/content";

export const metadata: Metadata = { title: "OG image", robots: { index: false, follow: false } };

export default function OgPage() {
  const p = getProfile();
  return (
    <div className="fixed left-0 top-0 flex h-[630px] w-[1200px] items-center justify-between bg-[#1B2CC1] px-16 text-white">
      <div>
        <p className="display text-[122px]">{p.name.split(" ")[0]}<br />{p.name.split(" ")[1]}</p>
        <p className="mt-8 text-[34px] font-semibold">{p.headline}</p>
      </div>
      <Image src={p.photo} alt="" width={364} height={480} priority className="rounded-3xl" />
    </div>
  );
}

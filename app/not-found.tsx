import Link from "next/link";

export default function NotFound() {
  return (
    <main className="fixed inset-0 grid place-content-center gap-5 text-center">
      <h1 className="text-lg text-white/80">Nothing out here.</h1>
      <Link href="/" className="rounded-full border border-white/25 px-5 py-3 text-sm hover:border-gold hover:text-gold">Drift back</Link>
    </main>
  );
}

"use client";
// Certification card. Front: art, name, issuer, year, with a foil sheen on hover. Click, Enter or Space flips it
// (rotateY 180deg) to issued, expires, credential ID with copy, and "Verify" when a credential URL exists.
// The front is a real <button>; whichever face is hidden is inert so keyboard focus never lands on it.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, RotateCcw } from "lucide-react";
import clsx from "clsx";
import type { CertView } from "@/lib/content";
import { initials } from "@/components/ui/LogoPlaque";
import { useToast } from "@/components/ui/Toast";
import { gsap, registerGsap, prefersReduced, inViewportNow, useIsoLayoutEffect, DUR } from "@/lib/motion";
import { revealOnce } from "@/components/ui/Reveal";
import Tilt from "@/components/ui/Tilt";

const FOIL =
  "linear-gradient(115deg, #ff3b6b 0%, #ffb23b 18%, #f5ff5a 34%, #3bffb0 50%, #3bb6ff 66%, #9a5bff 82%, #ff3b6b 100%)";

function Art({ cert }: { cert: CertView }) {
  if (cert.art.kind === "badge" && cert.art.src) {
    // Fixed 140px square, no plaque: every badge fits the same box, so they read at one visual size.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={cert.art.src} alt="" width={140} height={140} loading="lazy" decoding="async" className="size-[140px] object-contain drop-shadow-[0_10px_12px_rgb(20_19_17/.25)]" />
    );
  }
  if (cert.art.kind === "logo" && cert.art.src) {
    return (
      <span className="grid h-[96px] w-[132px] place-items-center rounded-[12px] border border-[#E4DFD3] bg-[#FBFAF6] p-4 shadow-[0_1px_0_rgb(20_19_17/.06),0_10px_20px_-14px_rgb(20_19_17/.5)] in-data-[lights=off]:border-transparent">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cert.art.src} alt="" width={100} height={64} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  // No art at all: issuer initials in a double ring, so it still reads as a seal.
  return (
    <span className="grid size-[96px] place-items-center rounded-full border-2 border-ink/25 p-2">
      <span className="grid size-full place-items-center rounded-full border border-ink/25 bg-wall">
        <span aria-hidden className="text-[30px] font-extrabold leading-none tracking-[-.02em] text-ink" style={{ fontVariationSettings: '"wdth" 80' }}>
          {initials(cert.issuer)}
        </span>
      </span>
    </span>
  );
}

export default function CertCard({ cert, index }: { cert: CertView; index: number }) {
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const { show } = useToast();
  const root = useRef<HTMLDivElement>(null);
  const foil = useRef<HTMLSpanElement>(null);
  const front = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const moved = useRef(false); // skip focus moves on first render

  // Entry: rise once; on touch a single foil sweep plays as the card arrives.
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el || inViewportNow(el)) return;
    if (prefersReduced()) return revealOnce(el, { opacity: 0 }, { opacity: 1, duration: DUR.reducedFade, ease: "none" });
    return revealOnce(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: DUR.reveal, ease: "expo.out", delay: (index % 6) * 0.04 });
  }, [index]);

  useEffect(() => {
    const el = root.current;
    const f = foil.current;
    if (!el || !f || prefersReduced() || window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    registerGsap();
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        gsap.fromTo(f, { opacity: 0.35, backgroundPositionX: "0%" }, { backgroundPositionX: "100%", duration: 1.1, ease: "power2.inOut" });
        gsap.to(f, { opacity: 0, duration: 0.5, delay: 0.8 });
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    (flipped ? back : front).current?.focus({ preventScroll: true });
  }, [flipped]);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !foil.current) return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 100;
    foil.current.style.backgroundPosition = `${x}% 50%`;
  };

  const copy = async () => {
    if (!cert.credentialId) return;
    try {
      await navigator.clipboard.writeText(cert.credentialId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      console.warn("Clipboard unavailable");
    }
    show("Copied");
  };

  const year = cert.issued?.slice(0, 4) ?? "";

  return (
    <div ref={root} data-testid="cert-card" data-cert={cert.id} className="mx-auto w-full max-w-[200px] [perspective:1000px]">
      <Tilt max={10}>
      <div
        onPointerMove={onMove}
        onKeyDown={(e) => {
          if (e.key === "Escape" && flipped) setFlipped(false);
        }}
        className="relative aspect-[200/290] w-full"
      >
        <div
          className={clsx(
            "absolute inset-0 transition-transform duration-[600ms] ease-[cubic-bezier(.65,0,.35,1)] [transform-style:preserve-3d] motion-reduce:duration-0",
            flipped && "[transform:rotateY(180deg)]",
          )}
        >
          {/* Front */}
          <button
            ref={front}
            type="button"
            aria-pressed={flipped}
            inert={flipped}
            onClick={() => setFlipped(true)}
            data-cursor="view"
            data-cursor-label="Flip"
            className="group absolute inset-0 flex flex-col items-center overflow-hidden rounded-[var(--r-card)] border border-line bg-wall-2 p-4 text-center shadow-[0_1px_0_rgb(20_19_17/.06),0_16px_28px_-18px_rgb(20_19_17/.4)] outline-offset-4 transition-[translate,box-shadow] duration-[160ms] [backface-visibility:hidden] hover:-translate-y-1 in-data-[lights=off]:shadow-none"
          >
            <span className="grid h-[140px] w-full shrink-0 place-items-center">
              <Art cert={cert} />
            </span>
            {/* Two full lines reserved (2 x 18px) so the name is never sliced under the issuer line. */}
            <span className="mt-3 line-clamp-2 min-h-[36px] pb-px text-[14px] font-[650] leading-[18px] text-ink [overflow-wrap:anywhere]">{cert.name}</span>
            <span className="mt-auto flex w-full flex-col gap-0.5">
              <span className="label truncate text-ink-3">{cert.issuer}</span>
              {year && <span className="label text-ink-3">{year}</span>}
            </span>
            <span
              ref={foil}
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-0 mix-blend-color-dodge transition-opacity duration-[420ms] group-hover:opacity-35"
              style={{ background: FOIL, backgroundSize: "300% 100%", backgroundPosition: "30% 50%" }}
            />
          </button>

          {/* Back */}
          <div
            role="group"
            aria-label={`${cert.name}, details`}
            inert={!flipped}
            className="absolute inset-0 flex flex-col gap-3 overflow-hidden rounded-[var(--r-card)] border border-line bg-wall-2 p-4 text-left shadow-[0_1px_0_rgb(20_19_17/.06),0_16px_28px_-18px_rgb(20_19_17/.4)] [backface-visibility:hidden] [transform:rotateY(180deg)] in-data-[lights=off]:shadow-none"
          >
            <p className="line-clamp-2 text-[13px] font-[650] leading-[17px] text-ink">{cert.name}</p>
            <dl className="flex flex-col gap-2 text-[13px] leading-[17px]">
              <div>
                <dt className="label text-ink-3">Issued</dt>
                <dd className="text-ink">{cert.issuedLabel}</dd>
              </div>
              <div>
                <dt className="label text-ink-3">Expires</dt>
                <dd className="text-ink">{cert.expiresLabel ?? "Does not expire"}</dd>
              </div>
              <div>
                <dt className="label text-ink-3">Credential ID</dt>
                <dd className="flex items-center gap-1.5 text-ink">
                  {cert.credentialId ? (
                    <>
                      <code className="min-w-0 break-all font-mono text-[12px] leading-4">{cert.credentialId}</code>
                      <button
                        type="button"
                        onClick={copy}
                        aria-label="Copy credential ID"
                        data-cursor="link"
                        className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink transition-colors hover:bg-ink hover:text-wall"
                      >
                        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                      </button>
                    </>
                  ) : (
                    <span className="text-ink-3">Not listed</span>
                  )}
                </dd>
              </div>
            </dl>
            <div className="mt-auto flex items-center gap-2">
              {cert.credentialUrl && (
                <a
                  href={cert.credentialUrl}
                  target="_blank"
                  rel="noopener"
                  data-cursor="link"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-wall"
                >
                  Verify
                  <ExternalLink size={13} aria-hidden />
                </a>
              )}
              <button
                ref={back}
                type="button"
                onClick={() => setFlipped(false)}
                data-cursor="link"
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-ink hover:text-wall"
              >
                <RotateCcw size={13} aria-hidden />
                Back
              </button>
            </div>
          </div>
        </div>
      </div>
      </Tilt>
    </div>
  );
}

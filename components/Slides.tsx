"use client";
// A project's pictures: arrows on both sides, a dot for each, and they move on by themselves.
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { ProjectView } from "@/lib/content";

const STEP_MS = 4000; // long enough to take in one screenshot

export default function Slides({ p, size }: { p: ProjectView; size: string }) {
  const shots = [p.cover, ...p.gallery].filter((m) => m !== null);
  const many = shots.length > 1;
  const box = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  const [seen, setSeen] = useState(false); // on screen: pictures never move where nobody looks
  const [held, setHeld] = useState(false); // the pointer or keyboard is on them
  const go = (n: number) => setI((n + shots.length) % shots.length);

  useEffect(() => {
    if (!box.current || !many) return;
    let first = true;
    const io = new IntersectionObserver(([e]) => {
      // Someone who asked for less motion starts paused and can still press play.
      if (first && matchMedia("(prefers-reduced-motion: reduce)").matches) setPlay(false);
      first = false;
      setSeen(e.isIntersecting);
    }, { threshold: 0.5 });
    io.observe(box.current);
    return () => io.disconnect();
  }, [many]);

  useEffect(() => {
    if (!many || !play || !seen || held) return;
    const t = setTimeout(() => setI((n) => (n + 1) % shots.length), STEP_MS);
    return () => clearTimeout(t);
  }, [i, many, play, seen, held, shots.length]);

  // They sit over the picture's edge, so they hide as little of it as they can.
  const arrow = "absolute top-1/2 flex size-10 lg:size-12 -translate-y-1/2 items-center justify-center rounded-full bg-c text-white shadow-[0_0_0_3px_var(--page),0_4px_14px_rgb(17_19_26/.45)] hover:brightness-85";
  return (
    <div
      ref={box}
      className={size}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="relative">
        <div className={`relative aspect-[16/10] overflow-hidden rounded-2xl ${many || shots[0] ? "bg-soft" : "bg-c"}`}>
          {shots.map((m, n) => (
            <Image
              key={m.src}
              src={m.src}
              alt={m.alt}
              fill
              loading="lazy"
              aria-hidden={n !== i}
              className={`object-contain transition-opacity duration-300 ${n === i ? "" : "opacity-0"}`}
              // The small thumbnail shows until the full picture arrives, so a click never flashes empty.
              style={n === 0 && p.thumb ? { backgroundImage: `url(${p.thumb.src})`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" } : undefined}
            />
          ))}
          {!shots.length && <span aria-hidden className="display absolute inset-x-7 bottom-6 text-[clamp(44px,7vw,104px)] text-white [overflow-wrap:anywhere]">{p.name}</span>}
        </div>
        {many && (
          <>
            <button type="button" aria-label={`Previous picture of ${p.name}`} onClick={() => go(i - 1)} className={`${arrow} -left-3 lg:-left-5`}><ChevronLeft size={28} strokeWidth={2.75} aria-hidden /></button>
            <button type="button" aria-label={`Next picture of ${p.name}`} onClick={() => go(i + 1)} className={`${arrow} -right-3 lg:-right-5`}><ChevronRight size={28} strokeWidth={2.75} aria-hidden /></button>
          </>
        )}
      </div>
      {many && (
        <div role="group" aria-label={`Pictures of ${p.name}`} className="mt-2 flex items-center gap-2">
          <button type="button" aria-label={play ? "Pause the pictures" : "Play the pictures"} onClick={() => setPlay(!play)} className="flex size-8 items-center justify-center rounded-full bg-c text-white hover:brightness-85">
            {play ? <Pause size={15} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={15} fill="currentColor" strokeWidth={0} aria-hidden />}
          </button>
          {shots.map((m, n) => (
            <button key={m.src} type="button" aria-label={`Picture ${n + 1}`} aria-pressed={n === i} onClick={() => setI(n)} className="group flex h-8 flex-1 max-w-14 items-center">
              <span className="h-2 w-full rounded-full bg-line group-hover:bg-ink-2 group-aria-pressed:bg-mark" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

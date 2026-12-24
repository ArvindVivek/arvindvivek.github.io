"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { LINKS, NAME } from "@/lib/site";
import { PLACE_IDS, PLACES, type PlaceId } from "@/lib/space/places";
import type { World } from "@/lib/space/world";
import Clock from "./Clock";

type State = "loading" | "ready" | "failed";

export default function Space() {
  const canvas = useRef<HTMLCanvasElement>(null), world = useRef<World | null>(null), ring = useRef<HTMLSpanElement>(null), charge = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>("loading"), [place, setPlace] = useState<PlaceId>("astronaut"), [hover, setHover] = useState<PlaceId | null>(null), [awake, setAwake] = useState(false);

  useEffect(() => {
    let gone = false, w: World | null = null;
    (async () => {
      try {
        const { World } = await import("@/lib/space/world"); if (gone || !canvas.current) return;
        w = world.current = new World(canvas.current, {
          progress: (n) => ring.current?.style.setProperty("--n", String(n)), ready: () => setState("ready"), place: setPlace, hover: setHover, awake: setAwake,
          charge: (n) => charge.current?.style.setProperty("transform", `scaleX(${n})`),
        }, matchMedia("(prefers-reduced-motion: reduce)").matches);
        await w.start();
      } catch (e) { console.error(e); if (!gone) setState("failed"); }
    })();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") world.current?.go("astronaut"); };
    addEventListener("keydown", key);
    return () => { gone = true; removeEventListener("keydown", key); w?.dispose(); world.current = null; };
  }, []);

  const here = PLACES[place], on = state === "ready", press = () => world.current?.press(), release = () => world.current?.release();
  const shown = hover && hover !== place ? PLACES[hover].name : null;
  return (
    <main className="fixed inset-0">
      <h1 className="sr-only">{NAME}</h1>
      <canvas ref={canvas} aria-label="A scene in deep space with an astronaut, a lost ship, a rocket and a black hole" role="img" className={`absolute inset-0 h-full w-full transition-opacity duration-[1600ms] ${on ? "opacity-100" : "opacity-0"} ${hover ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`} />
      {state === "failed" && <div className="absolute inset-0 grid place-content-center justify-items-center gap-6"><Image src="/og.png" width={1200} height={630} alt="An astronaut drifting in space" className="w-[min(100vw,1200px)]" /><p className="px-6 text-center text-white/70">This device can&apos;t draw the 3D scene.</p></div>}

      <button type="button" onClick={() => world.current?.go("astronaut")} aria-label="Back to the astronaut" className={`absolute top-[max(20px,env(safe-area-inset-top))] left-5 size-[54px] rounded-full transition-[transform,scale] duration-300 hover:scale-105 md:top-8 md:left-8 md:size-[64px]`}>
        <Image src="/avatar.webp" alt="" width={64} height={64} priority draggable={false} className="size-full rounded-full ring-1 ring-white/20" />
        {!on && <span ref={ring} aria-hidden className="absolute -inset-1.5 rounded-full" style={{ background: "conic-gradient(var(--color-gold) calc(var(--n, 0) * 360deg), rgb(255 255 255 / .12) 0)", mask: "radial-gradient(closest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))" }} />}
      </button>
      <nav aria-label="Links" className="absolute top-[max(25px,env(safe-area-inset-top))] right-3 md:top-[42px] md:right-8">
        <ul className="flex md:gap-1">
          {LINKS.map((l) => (
            <li key={l.label}><a href={l.href} aria-label={l.label} title={l.label} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="grid size-11 place-content-center text-white/65 transition-colors duration-200 hover:text-gold"><svg aria-hidden viewBox="0 0 24 24" className="size-[19px] fill-current"><path d={l.path} /></svg></a></li>
          ))}
        </ul>
      </nav>

      <footer className="over pointer-events-none absolute bottom-[max(24px,env(safe-area-inset-bottom))] left-8 hidden gap-1.5 text-[13px] text-white/65 md:grid"><Clock /><p>© 2026 {NAME}</p></footer>
      <div className={`absolute inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 transition-opacity delay-[3800ms] duration-1000 ${on ? "opacity-100" : "pointer-events-none opacity-0"}`} inert={!on}>
        <button type="button" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (here.hold) press(); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onClick={() => { if (!here.hold) press(); }} onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (here.hold && !e.repeat && (e.key === " " || e.key === "Enter")) press(); }} onKeyUp={release} onBlur={release}
          className="over relative h-11 touch-none px-5 text-[14px] text-white/90 transition-colors select-none hover:text-gold">
          <span className={shown ? "" : "breathe"}>{shown ?? (awake && here.actAgain ? here.actAgain : here.act)}</span>
          {here.hold && <span aria-hidden className="absolute inset-x-5 bottom-1.5 h-px bg-white/15"><span ref={charge} className="block h-full origin-left bg-gold" style={{ transform: "scaleX(0)" }} /></span>}
        </button>
        <div role="group" aria-label="Places" className="flex">
          {PLACE_IDS.map((id) => (
            <button key={id} type="button" aria-label={PLACES[id].name} title={PLACES[id].name} aria-pressed={place === id} onClick={() => world.current?.go(id)} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} className="group grid h-10 w-9 place-content-center">
              <span className="block size-[7px] rounded-full bg-white/40 transition-all duration-300 group-hover:bg-white group-aria-pressed:scale-125 group-aria-pressed:bg-gold" />
            </button>
          ))}
        </div>
        <footer className="over flex w-full justify-between px-5 text-[12px] text-white/65 md:hidden"><p>© 2026 {NAME}</p><Clock /></footer>
      </div>
    </main>
  );
}

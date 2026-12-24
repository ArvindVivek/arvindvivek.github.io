"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { LINKS, NAME } from "@/lib/site";
import { PLACE_IDS, PLACES } from "@/lib/space/map";
import type { Sound } from "@/lib/space/sound";
import type { Graphics, Hint, Resume, World } from "@/lib/space/world";
import Clock from "./Clock";

const keep = (g: Graphics) => { try { localStorage.setItem("graphics", g); } catch { /* private window */ } };
type State = "loading" | "ready" | "failed";
const Keys = ({ keys }: { keys: string[] }) => <span className="flex gap-1">{keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</span>;
const TEACH: Record<Exclude<Hint, null>, { keys: string[]; does: string; touch: string }> = {
  fly: { keys: ["W", "A", "S", "D"], does: "fly", touch: "Left thumb to fly" }, look: { keys: ["Click"], does: "then move the mouse to look", touch: "Right thumb to look" }, boost: { keys: ["Shift"], does: "boost", touch: "Push the stick further to boost" },
  zoom: { keys: ["Scroll"], does: "zoom", touch: "Pinch on the right side to zoom" },
};

const GRAPHICS: { id: Graphics; name: string; note: string }[] = [
  { id: "auto", name: "Auto", note: "fits your device" }, { id: "quality", name: "Quality", note: "best looks" }, { id: "performance", name: "Performance", note: "smoothest" },
];

export default function Space() {
  const canvas = useRef<HTMLCanvasElement>(null), world = useRef<World | null>(null), bar = useRef<HTMLSpanElement>(null), mark = useRef<HTMLDivElement>(null), stick = useRef<HTMLDivElement>(null), losses = useRef(0), sound = useRef<Sound | null>(null);
  const [state, setState] = useState<State>("loading"), [hint, setHint] = useState<{ h: Hint; touch: boolean }>({ h: null, touch: false }), [bare, setBare] = useState(false), [act, setAct] = useState<string | null>(null), [round, setRound] = useState(0), [graphics, setGraphics] = useState<Graphics>("auto"), [open, setOpen] = useState(false), [loud, setLoud] = useState<boolean | null>(null), [held, setHeld] = useState(false), resume = useRef<Resume | null>(null);

  const hearing = (on: boolean) => { sound.current?.set(on); setLoud(on); };

  useEffect(() => {
    let gone = false, w: World | null = null;
    (async () => {
      try {
        const [{ World }, { Sound }] = await Promise.all([import("@/lib/space/world"), import("@/lib/space/sound")]), c = canvas.current; if (gone || !c) return; sound.current ??= new Sound(); setLoud(sound.current.on);
        let chosen: Graphics = "auto"; try { const s = localStorage.getItem("graphics"); if (s === "quality" || s === "performance") chosen = s; } catch { /* private window */ } setGraphics(chosen);
        w = world.current = new World(c, {
          progress: (n) => bar.current?.style.setProperty("transform", `scaleX(${n})`), ready: () => setState("ready"), hint: (h, touch) => setHint({ h, touch }), act: setAct,
          stick: (s) => { const e = stick.current; if (!e) return; e.style.opacity = s ? "1" : "0"; if (!s) return; const far = Math.hypot(s.dx, s.dy), k = 56 * Math.min(1, 1.9 / (far || 1)); e.style.transform = `translate(${s.x}px, ${s.y}px)`; e.dataset.boost = String(far > 1.7); (e.firstElementChild as HTMLElement).style.transform = `translate(${(s.dx * k).toFixed(1)}px, ${(s.dy * k).toFixed(1)}px)`; },
          // The graphics chip was reset: start again on a new canvas, a few times at most.
          lost: () => { if (gone) return; keep("auto"); setHint({ h: null, touch: false }); setAct(null); if (++losses.current > 3) { setState("failed"); return; } setState("loading"); setTimeout(() => { if (!gone) setRound((r) => r + 1); }, 800); },
          // Written straight to the page: this runs every frame.
          mark: (m) => { const e = mark.current; if (!e) return; e.style.opacity = m ? "1" : "0"; if (!m) return; e.style.transform = `translate(${(m.x * innerWidth).toFixed(1)}px, ${(m.y * innerHeight).toFixed(1)}px)`; e.dataset.seen = String(m.seen); e.children[1].textContent = PLACES[m.id].name; e.children[2].textContent = m.far < 1000 ? `${Math.round(m.far / 10) * 10} m` : `${(m.far / 1000).toFixed(1)} km`; },
        }, matchMedia("(prefers-reduced-motion: reduce)").matches, chosen, resume.current, sound.current);
        Object.assign(c, { world: w, sound: sound.current }); await w.start();
      } catch (e) { console.error(e); if (!gone) setState("failed"); }
    })();
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.repeat) return; if (e.code === "KeyH") setBare((b) => !b); if (e.code === "KeyM") hearing(!sound.current?.on); };
    addEventListener("keydown", key);
    return () => { gone = true; removeEventListener("keydown", key); w?.dispose(); world.current = null; };
  }, [round]);
  useEffect(() => () => { sound.current?.dispose(); sound.current = null; }, []);

  // The scene hides the cursor while the mouse looks around: say how to get it back.
  useEffect(() => { const change = () => setHeld(!!document.pointerLockElement); document.addEventListener("pointerlockchange", change); return () => document.removeEventListener("pointerlockchange", change); }, []);

  /** A soft click answers every button. */
  const tap = () => sound.current?.play("tap");
  /** Builds the world again with other graphics, and goes on from the same spot. */
  const choose = (g: Graphics) => { tap(); setOpen(false); if (g === graphics || state !== "ready") return; const s = world.current?.state; if (s) resume.current = { at: s.at, look: s.look as [number, number], sky: s.sky, zoom: s.zoom }; keep(g); setGraphics(g); setAct(null); setState("loading"); setRound((r) => r + 1); };

  const on = state === "ready", teach = hint.h && TEACH[hint.h];
  return (
    <main className="fixed inset-0">
      <h1 className="sr-only">{NAME}</h1>
      <canvas key={round} ref={canvas} aria-label="Open space seen from behind an astronaut: a dead ship, a glass garden, a stone gate and a black hole" role="img" className={`absolute inset-0 h-full w-full transition-opacity duration-[1600ms] ${on ? "opacity-100" : "opacity-0"}`} />
      {state === "failed" && <div className="absolute inset-0 grid place-content-center justify-items-center gap-6"><Image src="/og.png" width={1200} height={630} alt="An astronaut drifting in space" className="w-[min(100vw,1200px)]" /><p className="px-6 text-center text-white/70">This device can&apos;t draw the 3D scene.</p></div>}
      {state === "loading" && <div role="status" aria-label="Loading" className="absolute top-1/2 left-1/2 h-px w-40 -translate-x-1/2 overflow-hidden bg-white/15"><span ref={bar} className="block h-full origin-left bg-gold transition-transform duration-500" style={{ transform: "scaleX(0)" }} /></div>}

      <div className={`transition-opacity duration-500 ${bare ? "pointer-events-none opacity-0" : ""}`} inert={bare}>
        <div ref={stick} aria-hidden className="stick"><i /></div>
        <div ref={mark} aria-hidden className="mark over"><i /><b /><span /></div>
        <button type="button" onClick={(e) => { tap(); world.current?.home(); e.currentTarget.blur(); }} aria-label="Back to the start" title="Back to the start" className="absolute top-[max(20px,env(safe-area-inset-top))] left-5 size-[54px] rounded-full transition-[scale] duration-300 hover:scale-105 md:top-8 md:left-8 md:size-[64px]">
          <Image src="/avatar.webp" alt="" width={64} height={64} priority draggable={false} className="size-full rounded-full ring-1 ring-white/20" />
        </button>
        <nav aria-label="Links" className="absolute top-[max(25px,env(safe-area-inset-top))] right-3 md:top-[42px] md:right-8">
          <ul className="flex md:gap-1">
            {LINKS.map((l) => (
              <li key={l.label}><a href={l.href} aria-label={l.label} title={l.label} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="grid size-11 place-content-center text-white/70 transition-colors duration-200 hover:text-gold"><svg aria-hidden viewBox="0 0 24 24" className="size-[19px] fill-current"><path d={l.path} /></svg></a></li>
            ))}
          </ul>
        </nav>
        {/* For the keyboard: hidden until tabbed to, then the suit flies there by itself. */}
        <nav aria-label="Fly to" className="absolute top-28 left-8 grid justify-items-start gap-1">{PLACE_IDS.map((id) => <button key={id} type="button" disabled={!on} onClick={() => world.current?.goTo(id)} className="sr-only focus-visible:not-sr-only focus-visible:bg-night/80 focus-visible:px-3 focus-visible:py-2 focus-visible:text-[13px]">Fly to {PLACES[id].name}</button>)}</nav>

        <p aria-live="polite" className={`over pointer-events-none absolute inset-x-0 bottom-[max(72px,env(safe-area-inset-bottom))] flex items-center justify-center gap-3 text-[14px] text-white/85 transition-opacity duration-700 md:bottom-12 ${teach || act ? "opacity-100" : "opacity-0"}`}>{act ? <button type="button" onClick={(e) => { world.current?.use(); e.currentTarget.blur(); }} className="pill pointer-events-auto flex min-h-11 items-center gap-3 px-5"><span className="contents pointer-coarse:hidden"><Keys keys={["F"]} /></span><span className="pointer-coarse:rounded-full pointer-coarse:border pointer-coarse:border-white/35 pointer-coarse:bg-night/60 pointer-coarse:px-5 pointer-coarse:py-2">{act}</span></button> : (teach && (hint.touch ? teach.touch : <><Keys keys={teach.keys} />{teach.does}</>))}</p>
        <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }} className="absolute top-[76px] right-4 flex flex-col items-end gap-2 text-[13px] md:top-auto md:right-8 md:bottom-4 md:flex-col-reverse">
          <div className="flex items-center gap-1">
            <button type="button" disabled={loud === null} aria-pressed={!!loud} aria-label="Sound" title={loud ? "Sound on (M)" : "Sound off (M)"} data-on={loud} onClick={(e) => { hearing(!loud); tap(); e.currentTarget.blur(); }} className="sound grid size-11 place-content-center text-white/70 transition-colors hover:text-gold"><svg aria-hidden viewBox="0 0 24 24"><path className="body" d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5z" /><path className="wave" d="M15.2 9.2a4 4 0 0 1 0 5.6" /><path className="wave" d="M17.9 6.6a7.7 7.7 0 0 1 0 10.8" /><path className="slash" d="M15.8 9.6l4.8 4.8" /><path className="slash" d="M20.6 9.6l-4.8 4.8" /></svg></button>
            <button type="button" aria-expanded={open} disabled={!on} onClick={(e) => { tap(); setOpen(!open); e.currentTarget.focus(); }} className="over min-h-11 px-1 text-white/70 transition-colors hover:text-gold">Graphics: {GRAPHICS.find((g) => g.id === graphics)!.name}</button>
          </div>
          {open && <div role="group" aria-label="Graphics" className="grid min-w-52 rounded-xl border border-white/15 bg-night/85 p-1.5">{GRAPHICS.map((g) => <button key={g.id} type="button" aria-pressed={g.id === graphics} onClick={() => choose(g.id)} className={`flex min-h-11 items-center justify-between gap-6 rounded-lg px-3 text-left hover:bg-white/10 ${g.id === graphics ? "text-gold" : "text-white/90"}`}>{g.name}<span className="text-white/65">{g.note}</span></button>)}</div>}
          {held && <p className="over pointer-events-none flex items-center gap-2 px-1 text-white/70"><Keys keys={["Esc"]} />to show the cursor</p>}
        </div>
        <footer className="over pointer-events-none absolute inset-x-5 bottom-[max(18px,env(safe-area-inset-bottom))] flex flex-row-reverse justify-between text-[12px] text-white/70 md:inset-x-8 md:bottom-6 md:flex-col md:gap-1.5 md:text-[13px]"><Clock /><p>© 2026 {NAME}</p></footer>
      </div>
    </main>
  );
}

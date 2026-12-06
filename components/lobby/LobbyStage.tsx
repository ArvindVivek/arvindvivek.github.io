"use client";
// Client half of the Lobby: the sticky stage, text measuring, scroll progress (lights at .22,
// mobile .08; the wall parts from .35), pointer and hover, and the lazy WebGL wall with its
// DOM fallback. The text block itself is server-rendered and arrives as children.
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import type { WallAtlas, WallTile } from "@/lib/contracts";
import { wallLayout, hitTest, PARALLAX, type WallLayout, type Rect } from "@/lib/gl/wall-layout";
import { usePageVisible } from "@/lib/env";
import { useLightsSequence, LIT_NOW } from "./useLightsSequence";
import WallStatic from "./WallStatic";
import type { WallCanvasProps } from "./WallCanvas";

export interface LobbyWall {
  desktop: WallTile[];
  mobile: WallTile[];
  atlas: { desktop: WallAtlas; mobile: WallAtlas } | null;
}

/** Mutable per-frame state shared with the canvas (never React state, so scrolling never re-renders). */
export interface LobbyRuntime {
  progress: number;
  pointer: { x: number; y: number; has: boolean; touchAt: number };
  start: number;
  hover: number;
  partPx: number;
  invalidate: (() => void) | null;
}

type GlState = "idle" | "loading" | "ready" | "failed";

const PART_FROM = 0.35;
const TEXT_GONE = 0.85;

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Fetches the atlas with byte progress, so the loading hairline means something. */
function fetchAtlas(src: string, onProgress: (p: number) => void): Promise<Blob> {
  return fetch(src).then(async (res) => {
    if (!res.ok || !res.body) throw new Error(`atlas ${res.status}`);
    const total = Number(res.headers.get("content-length")) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value as Uint8Array<ArrayBuffer>);
      got += value.length;
      if (total) onProgress(got / total);
    }
    return new Blob(chunks, { type: "image/webp" });
  });
}

export default function LobbyStage({ wall, children }: { wall: LobbyWall; children: React.ReactNode }) {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const visible = usePageVisible();

  const [view, setView] = useState<{ w: number; h: number; text: Rect } | null>(null);
  const [reduced, setReduced] = useState(false);
  const [touch, setTouch] = useState(false);
  const [inView, setInView] = useState(true);
  const [gl, setGl] = useState<GlState>("idle");
  const [load, setLoad] = useState(0);
  const [Canvas, setCanvas] = useState<ComponentType<WallCanvasProps> | null>(null);
  const [atlasBlob, setAtlasBlob] = useState<Promise<Blob> | null>(null);
  const [staticGone, setStaticGone] = useState(false);

  const mobile = (view?.w ?? 1440) < 768;
  const atlas = wall.atlas ? (mobile ? wall.atlas.mobile : wall.atlas.desktop) : null;
  const tiles = mobile ? wall.mobile : wall.desktop;
  const layout: WallLayout | null = view ? wallLayout({ w: view.w, h: view.h }, view.text) : null;
  const layoutRef = useRef<WallLayout | null>(null);
  useEffect(() => {
    layoutRef.current = layout;
  });

  const { phase, start, fire } = useLightsSequence(layout?.rows ?? 8);
  const runtime = useRef<LobbyRuntime>({
    progress: 0,
    pointer: { x: 0, y: 0, has: false, touchAt: -1e9 },
    start: Number.NaN,
    hover: -1,
    partPx: 0,
    invalidate: null,
  });

  // Measure the stage and the text block (offset* ignores the parting transform). Waits for fonts
  // so the wall never re-flows when the display face swaps in.
  useEffect(() => {
    const stage = stageRef.current;
    const text = textRef.current;
    if (!stage || !text) return;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      setView((prev) => {
        const next = {
          w: stage.clientWidth,
          h: stage.clientHeight,
          text: { x: text.offsetLeft, y: text.offsetTop, w: text.offsetWidth, h: text.offsetHeight },
        };
        return prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
    };
    const ro = new ResizeObserver(measure);
    document.fonts.ready.then(() => {
      if (!alive) return;
      measure();
      ro.observe(stage);
      ro.observe(text);
    });
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, []);

  // Environment, then the WebGL chunk after first paint (two frames) unless motion is reduced.
  useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        setReduced(rm);
        setTouch(coarse);
        if (rm || !wall.atlas) return;
        if (!webglAvailable()) {
          setGl("failed");
          return;
        }
        setGl("loading");
        const small = window.innerWidth < 768;
        const src = small ? wall.atlas.mobile.src : wall.atlas.desktop.src;
        const blob = fetchAtlas(src, (p) => setLoad(p * 0.9));
        blob.catch(() => setGl("failed"));
        setAtlasBlob(blob);
        import("./WallCanvas")
          .then((m) => setCanvas(() => m.default))
          .catch((err) => {
            console.error("Lobby wall: canvas failed to load", err);
            setGl("failed");
          });
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [wall.atlas]);

  // Pause everything while the Lobby is off-screen.
  useEffect(() => {
    const stage = stageRef.current?.parentElement;
    if (!stage) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    io.observe(stage);
    return () => io.disconnect();
  }, []);

  // Mirror the sequence start into the runtime each render (the hook owns it).
  useEffect(() => {
    runtime.current.start = start.current;
    runtime.current.invalidate?.();
  });

  // Scroll: pin progress, lights trigger (once), and the scrubbed parting.
  const firedRef = useRef(false);
  const applyScroll = useCallback(() => {
    const stage = stageRef.current;
    const section = stage?.parentElement;
    const text = textRef.current;
    if (!stage || !section || !text) return;
    const rect = section.getBoundingClientRect();
    const span = Math.max(1, rect.height - stage.clientHeight);
    const progress = Math.min(1, Math.max(0, -rect.top / span));
    const rt = runtime.current;
    rt.progress = progress;
    const threshold = window.innerWidth < 768 ? 0.08 : 0.22;
    if (!firedRef.current && progress >= threshold) {
      firedRef.current = true;
      fire();
    }
    const part = Math.min(1, Math.max(0, (progress - PART_FROM) / (1 - PART_FROM)));
    const fade = Math.min(1, Math.max(0, (progress - PART_FROM) / (TEXT_GONE - PART_FROM)));
    rt.partPx = part * 0.28 * window.innerHeight;
    stage.style.setProperty("--part", `${-rt.partPx}px`);
    text.style.transform = part > 0 ? `scale(${1 - 0.06 * part})` : "";
    text.style.opacity = fade > 0 ? String(1 - fade) : "";
    text.style.visibility = fade >= 1 ? "hidden" : "";
    rt.invalidate?.();
  }, [fire]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(applyScroll);
    };
    applyScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [applyScroll]);

  // Pointer: beam target, CSS mask position for the DOM night wall, and tile hover when lit.
  const updateHover = useCallback(
    (x: number, y: number, overText: boolean) => {
      const stage = stageRef.current;
      const lay = layoutRef.current;
      if (!stage || !lay) return;
      const rt = runtime.current;
      const lit = rt.start === LIT_NOW || (!Number.isNaN(rt.start) && phase === "lit");
      // Same offsets the shader applies (parallax uses the pointer target, close enough to hit).
      const nx = touch ? 0 : (x / stage.clientWidth) * 2 - 1;
      const ny = touch ? 0 : (y / stage.clientHeight) * 2 - 1;
      const idx =
        lit && !overText
          ? hitTest(lay, x, y, (r) => ({
              dx: nx * r.depth * PARALLAX,
              dy: ny * r.depth * PARALLAX + r.dir * rt.partPx,
            }))
          : -1;
      if (idx !== rt.hover) {
        rt.hover = idx;
        if (idx >= 0) {
          stage.dataset.cursor = "view";
          stage.dataset.cursorLabel = "Open";
          stage.style.cursor = "pointer";
        } else {
          delete stage.dataset.cursor;
          delete stage.dataset.cursorLabel;
          stage.style.cursor = "";
        }
      }
    },
    [phase, touch],
  );

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onMove = (e: PointerEvent) => {
      const b = stage.getBoundingClientRect();
      const x = e.clientX - b.left;
      const y = e.clientY - b.top;
      const p = runtime.current.pointer;
      p.x = x;
      p.y = y;
      p.has = true;
      if (e.pointerType === "touch") p.touchAt = performance.now();
      stage.style.setProperty("--bx", `${x}px`);
      stage.style.setProperty("--by", `${y}px`);
      const overText = !!textRef.current?.contains(e.target as Node);
      updateHover(x, y, overText);
      runtime.current.invalidate?.();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [updateHover]);

  const onClick = (e: React.MouseEvent) => {
    // Text-block controls and the DOM wall's own links handle their clicks.
    if (textRef.current?.contains(e.target as Node) || (e.target as Element).closest("a")) return;
    const idx = runtime.current.hover;
    if (idx < 0 || !tiles.length) return;
    router.push(`/work/${tiles[idx % tiles.length].slug}/`);
  };

  const onReady = useCallback(() => {
    setLoad(1);
    setGl("ready");
  }, []);
  const onLost = useCallback(() => setGl("failed"), []);
  const onBind = useCallback((invalidate: () => void) => {
    runtime.current.invalidate = invalidate;
  }, []);

  // After the canvas crossfades in over the lit DOM wall (400ms), drop the DOM wall.
  useEffect(() => {
    if (gl !== "ready") return;
    const t = window.setTimeout(() => setStaticGone(true), 450);
    return () => window.clearTimeout(t);
  }, [gl]);

  const showCanvas = !!(Canvas && atlasBlob && atlas && layout && gl !== "failed" && !reduced);
  const showStatic =
    !!(atlas && layout) && (reduced || gl === "failed" || (phase !== "night" && !(gl === "ready" && staticGone)));
  const statusText = gl === "ready" || gl === "failed" ? "Scroll, or flip the switch." : "Looking for the light switch…";

  return (
    <div
      ref={stageRef}
      data-lobby-stage=""
      data-phase={phase}
      data-gl={gl}
      data-no-beam=""
      onClick={onClick}
      className="sticky top-0 h-svh overflow-hidden"
    >
      {showStatic && atlas && layout && (
        <WallStatic layout={layout} tiles={tiles} atlas={atlas} phase={reduced ? "lit" : phase} animate={!reduced} />
      )}
      {showCanvas && Canvas && atlas && layout && atlasBlob && (
        <div
          className="absolute inset-0 transition-opacity ease-out"
          style={{ opacity: gl === "ready" ? 1 : 0, transitionDuration: phase === "night" ? "600ms" : "400ms" }}
        >
          <Canvas
            atlasBlob={atlasBlob}
            atlas={atlas}
            tiles={tiles}
            layout={layout}
            runtime={runtime}
            mobile={mobile}
            touch={touch}
            active={inView && visible}
            continuous={phase !== "lit"}
            onBind={onBind}
            onReady={onReady}
            onLost={onLost}
          />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 z-10 flex items-center">
        <div className="container-x">
          <div ref={textRef} data-lobby-text="" className="pointer-events-auto w-fit max-w-full origin-left">
            {children}
          </div>
        </div>
      </div>

      <div
        ref={statusRef}
        aria-live="polite"
        className="pointer-events-none absolute inset-x-0 bottom-6 z-10 transition-opacity duration-[420ms]"
        style={{ opacity: phase === "night" && !reduced ? 1 : 0 }}
      >
        <div className="container-x">
          {/* Backing pill: on narrow screens the status sits over the bottom row of tiles. */}
          <div className="inline-block rounded-[10px] bg-wall/85 px-3 py-2 backdrop-blur-[6px]">
            <p className="label text-ink-2" data-lobby-status="">
              {statusText}
            </p>
            <div className="mt-2 h-px w-48 bg-line">
              <div
                className="h-px origin-left bg-ink-3 transition-transform duration-[420ms] ease-out"
                style={{ transform: `scaleX(${gl === "ready" || gl === "failed" ? 1 : load})` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

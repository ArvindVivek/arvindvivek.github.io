"use client";
// The Lobby's WebGL wall: one orthographic R3F canvas in CSS px, one instanced quad mesh, plus the
// beam's dust. Loaded only through a dynamic import from LobbyStage, so three/R3F stay out of the
// first-load bundle. Per-frame inputs arrive through the shared `runtime` ref, never React state.
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { WallAtlas, WallTile } from "@/lib/contracts";
import type { WallLayout } from "@/lib/gl/wall-layout";
import { seeded, PARALLAX } from "@/lib/gl/wall-layout";
import { wallVertex, wallFragment, dustVertex, dustFragment } from "@/lib/gl/wall-shaders";
import { tileLight } from "./useLightsSequence";
import type { LobbyRuntime } from "./LobbyStage";

export interface WallCanvasProps {
  atlasBlob: Promise<Blob>;
  atlas: WallAtlas;
  tiles: WallTile[];
  layout: WallLayout;
  runtime: React.RefObject<LobbyRuntime>;
  mobile: boolean;
  touch: boolean;
  active: boolean;
  continuous: boolean;
  onBind: (invalidate: () => void) => void;
  onReady: () => void;
  onLost: () => void;
}

const BEAM_TINT = new THREE.Vector3(1, 0xe2 / 255, 0xb0 / 255);
const LINE = new THREE.Vector3(0x2a / 255, 0x28 / 255, 0x24 / 255);
const MARGIN = 32; // quad growth (px) so the lit drop shadow and hover halo have room to draw
const DUST = 220;
const BEAM_LERP = 0.12;
const WANDER_S = 9;

function hexToVec(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface Gfx {
  n: number;
  geometry: THREE.PlaneGeometry;
  material: THREE.ShaderMaterial;
  dustGeo: THREE.BufferGeometry;
  dustMat: THREE.ShaderMaterial;
}

function buildGfx(texture: THREE.Texture, atlas: WallAtlas, tiles: WallTile[], layout: WallLayout): Gfx {
  const n = layout.rects.length;
  const material = new THREE.ShaderMaterial({
    vertexShader: wallVertex,
    fragmentShader: wallFragment,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTex: { value: texture },
      uTexel: { value: new THREE.Vector2(1 / atlas.w, 1 / atlas.h) },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uPointerN: { value: new THREE.Vector2() },
      uParallax: { value: PARALLAX },
      uPartPx: { value: 0 },
      uMargin: { value: MARGIN },
      uBeam: { value: new THREE.Vector2(-1000, -1000) },
      uBeamOn: { value: 0 },
      uBeamR: { value: 300 },
      uBeamCore: { value: 110 },
      uBeamTint: { value: BEAM_TINT },
      uAmbient: { value: 0.035 },
      uRadius: { value: 6 },
      uLine: { value: LINE },
    },
  });

  const geometry = new THREE.PlaneGeometry(1, 1);
  const rect = new Float32Array(n * 4);
  const uv = new Float32Array(n * 4);
  const meta = new Float32Array(n * 4);
  const accent = new Float32Array(n * 3);
  layout.rects.forEach((r, i) => {
    const t = tiles[r.index % tiles.length];
    rect.set([r.x, r.y, r.w, r.h], i * 4);
    const cx = (t.cell % atlas.cols) * atlas.cellW;
    const cy = Math.floor(t.cell / atlas.cols) * atlas.cellH;
    uv.set([cx / atlas.w, cy / atlas.h, (cx + atlas.cellW) / atlas.w, (cy + atlas.cellH) / atlas.h], i * 4);
    meta.set([r.depth, r.dir, r.row, 0], i * 4);
    accent.set(hexToVec(t.accent), i * 3);
  });
  geometry.setAttribute("aRect", new THREE.InstancedBufferAttribute(rect, 4));
  geometry.setAttribute("aUv", new THREE.InstancedBufferAttribute(uv, 4));
  geometry.setAttribute("aMeta", new THREE.InstancedBufferAttribute(meta, 4));
  geometry.setAttribute("aAccent", new THREE.InstancedBufferAttribute(accent, 3));
  const dyn = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  dyn.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("aDyn", dyn);

  const dustMat = new THREE.ShaderMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uViewport: material.uniforms.uViewport,
      uBeam: material.uniforms.uBeam,
      uBeamR: material.uniforms.uBeamR,
      uBeamCore: material.uniforms.uBeamCore,
      uBeamTint: material.uniforms.uBeamTint,
      uBeamOn: { value: 0 },
      uTime: { value: 0 },
      uDpr: { value: 1 },
    },
  });
  const dustGeo = new THREE.BufferGeometry();
  const seed = new Float32Array(DUST * 4);
  for (let i = 0; i < DUST; i++) {
    // 1.5 to 3px motes in a 600px box around the beam, each drifting its own way.
    seed.set([seeded(i, 1) * 600, seeded(i, 2) * 600, 1.5 + seeded(i, 3) * 1.5, seeded(i, 4) * Math.PI * 2], i * 4);
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
  dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));

  return { n, geometry, material, dustGeo, dustMat };
}

interface Live {
  gfx: Gfx;
  beam: { x: number; y: number } | null;
  pointerN: { x: number; y: number };
  hover: Float32Array;
  born: number;
}

function Wall({ texture, atlas, tiles, layout, runtime, touch, dust }: {
  texture: THREE.Texture;
  atlas: WallAtlas;
  tiles: WallTile[];
  layout: WallLayout;
  runtime: React.RefObject<LobbyRuntime>;
  touch: boolean;
  dust: boolean;
}) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const dpr = useThree((s) => s.viewport.dpr);
  const gfx = useMemo(() => buildGfx(texture, atlas, tiles, layout), [texture, atlas, tiles, layout]);
  const live = useRef<Live | null>(null);

  useEffect(() => {
    const prev = live.current;
    live.current = {
      gfx,
      beam: prev?.beam ?? null,
      pointerN: prev?.pointerN ?? { x: 0, y: 0 },
      hover: new Float32Array(gfx.n),
      born: prev?.born ?? performance.now(),
    };
    invalidate();
    return () => {
      gfx.geometry.dispose();
      gfx.material.dispose();
      gfx.dustGeo.dispose();
      gfx.dustMat.dispose();
    };
  }, [gfx, invalidate]);

  useFrame((_, delta) => {
    const s = live.current;
    const rt = runtime.current;
    if (!s || !rt) return;
    const { material, geometry, dustMat, n } = s.gfx;
    const now = performance.now();
    const u = material.uniforms;
    const k = 1 - Math.pow(1 - BEAM_LERP, Math.min(delta, 0.1) * 60);
    let moving = false;

    // Beam target: the pointer; on touch screens a 9s figure-8 unless a finger dragged recently.
    const p = rt.pointer;
    let tx = size.width * 0.72;
    let ty = size.height * 0.4;
    if (touch && now - p.touchAt > 1500) {
      const w = ((now / 1000) * Math.PI * 2) / WANDER_S;
      tx = size.width * (0.5 + 0.32 * Math.sin(2 * w));
      ty = size.height * (0.5 + 0.4 * Math.sin(w));
      moving = true;
    } else if (p.has) {
      tx = p.x;
      ty = p.y;
    }
    if (!s.beam) s.beam = { x: tx, y: ty };
    s.beam.x += (tx - s.beam.x) * k;
    s.beam.y += (ty - s.beam.y) * k;
    if (Math.abs(tx - s.beam.x) + Math.abs(ty - s.beam.y) > 0.5) moving = true;

    const pnx = !touch && p.has ? (p.x / size.width) * 2 - 1 : 0;
    const pny = !touch && p.has ? (p.y / size.height) * 2 - 1 : 0;
    s.pointerN.x += (pnx - s.pointerN.x) * k;
    s.pointerN.y += (pny - s.pointerN.y) * k;
    if (Math.abs(pnx - s.pointerN.x) + Math.abs(pny - s.pointerN.y) > 0.002) moving = true;

    u.uViewport.value.set(size.width, size.height);
    u.uBeam.value.set(s.beam.x, s.beam.y);
    u.uPointerN.value.set(s.pointerN.x, s.pointerN.y);
    u.uPartPx.value = rt.partPx;
    // The beam fades in over 600ms once the wall is ready.
    const beamOn = Math.min(1, (now - s.born) / 600);
    u.uBeamOn.value = beamOn;
    if (beamOn < 1) moving = true;

    const dyn = geometry.getAttribute("aDyn") as THREE.InstancedBufferAttribute;
    const arr = dyn.array as Float32Array;
    let settled = true;
    for (let i = 0; i < n; i++) {
      const r = layout.rects[i];
      const { lit, shadow } = tileLight(rt.start, now, r.row, r.index);
      if (!Number.isNaN(rt.start) && (lit < 1 || shadow < 1)) settled = false;
      const target = rt.hover === r.index && lit >= 1 ? 1 : 0;
      const h = s.hover[i] + (target - s.hover[i]) * Math.min(1, k * 1.8);
      s.hover[i] = Math.abs(target - h) < 0.002 ? target : h;
      if (s.hover[i] !== target) moving = true;
      arr[i * 4] = lit;
      arr[i * 4 + 1] = shadow;
      arr[i * 4 + 2] = s.hover[i];
    }
    dyn.needsUpdate = true;
    if (!settled) moving = true;

    dustMat.uniforms.uTime.value = now / 1000;
    dustMat.uniforms.uDpr.value = dpr;
    dustMat.uniforms.uBeamOn.value = Number.isNaN(rt.start) ? beamOn : 0;

    // In demand mode keep drawing only while something is still settling.
    if (moving) invalidate();
  });

  return (
    <>
      <instancedMesh args={[gfx.geometry, gfx.material, gfx.n]} frustumCulled={false} />
      {dust && <points args={[gfx.dustGeo, gfx.dustMat]} frustumCulled={false} />}
    </>
  );
}

/** Decodes the prefetched atlas into an unflipped texture without mipmaps. */
function useAtlasTexture(atlasBlob: Promise<Blob>, onFail: () => void): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const failRef = useRef(onFail);
  useEffect(() => {
    failRef.current = onFail;
  });
  useEffect(() => {
    let alive = true;
    let made: THREE.Texture | null = null;
    atlasBlob
      .then((blob) => createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
      .then((bitmap) => {
        if (!alive) return bitmap.close();
        made = new THREE.Texture(bitmap as unknown as HTMLImageElement);
        made.flipY = false;
        made.generateMipmaps = false;
        made.minFilter = THREE.LinearFilter;
        made.magFilter = THREE.LinearFilter;
        made.needsUpdate = true;
        setTexture(made);
      })
      .catch((err) => {
        console.error("Lobby wall: atlas failed to load", err);
        if (alive) failRef.current();
      });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, [atlasBlob]);
  return texture;
}

/** Calls onReady after the first frame with the texture has been drawn. */
function ReadySignal({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  });
  return null;
}

export default function WallCanvas({ atlasBlob, atlas, tiles, layout, runtime, mobile, touch, active, continuous, onBind, onReady, onLost }: WallCanvasProps) {
  const texture = useAtlasTexture(atlasBlob, onLost);
  const frameloop = !active ? "never" : continuous ? "always" : "demand";

  return (
    <div className="absolute inset-0" data-no-beam="" data-loop={frameloop}>
      <Canvas
        orthographic
        flat
        linear
        dpr={mobile ? [1, 1.5] : [1, 2]}
        frameloop={frameloop}
        gl={{ antialias: false, alpha: true, powerPreference: "high-performance", premultipliedAlpha: true }}
        style={{ position: "absolute", inset: 0 }}
        onCreated={({ gl, invalidate }) => {
          gl.setClearColor(0x000000, 0);
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onLost();
          });
          onBind(invalidate);
        }}
      >
        {texture && (
          <>
            <Wall texture={texture} atlas={atlas} tiles={tiles} layout={layout} runtime={runtime} touch={touch} dust={!mobile && !touch} />
            <ReadySignal onReady={onReady} />
          </>
        )}
      </Canvas>
    </div>
  );
}

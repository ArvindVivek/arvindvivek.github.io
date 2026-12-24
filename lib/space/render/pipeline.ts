import { BlendFunction, BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import * as THREE from "three";
import type { SunLight } from "three/addons/lights/SunLight.js";
import { GtaoPass, TaaPass } from "./passes";
import { VolumePass } from "./volume";

export type Tier = { name: "high" | "mid" | "low"; ratio: number; shadow: number; pcss: number; slices: number; steps: number; reflect: number; haze: number; /** screen-space shading in corners */ ao: boolean; rocks: number; dust: number; bend: number; gate: number; hole: number };
/** Picks a tier from the graphics chip's name, the screen and the processor. A chip built into a cheap processor gets the middle one however many cores stand beside it. */
export function pick(chip: string, small: boolean, cores: number): Tier["name"] {
  if (small || /swiftshader|llvmpipe|software|basic render/i.test(chip)) return "low"; return cores <= 4 || /intel|uhd|iris|mali|adreno|powervr|vega \d|radeon(\(tm\))? graphics/i.test(chip) ? "mid" : "high";
}
/** What each kind of device gets. Tiers change looks, never how it plays. */
export const TIERS: Record<Tier["name"], Tier> = {
  high: { name: "high", ratio: 1.5, shadow: 2048, pcss: 20, slices: 2, steps: 6, reflect: 1024, haze: 22, ao: true, rocks: 700, dust: 700, bend: 130, gate: 12000, hole: 7000 },
  mid: { name: "mid", ratio: 1.25, shadow: 1536, pcss: 14, slices: 1, steps: 6, reflect: 768, haze: 14, ao: true, rocks: 450, dust: 700, bend: 90, gate: 6000, hole: 3500 },
  low: { name: "low", ratio: 1.4, shadow: 1024, pcss: 8, slices: 1, steps: 4, reflect: 512, haze: 8, ao: false, rocks: 250, dust: 300, bend: 60, gate: 2000, hole: 1200 },
};

/** Draw, occlude, steady, then light effects and film grain, in that order. */
export class Pipeline {
  readonly composer: EffectComposer; readonly taa: TaaPass; readonly bloom: BloomEffect; readonly haze: VolumePass; private ao: GtaoPass; private plain = false; readonly split = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0003, 0.0003), radialModulation: true, modulationOffset: 0.3 });
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, carry: THREE.Object3D, sun: SunLight, tier: Tier) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }); this.composer.addPass(new RenderPass(scene, eye));
    this.ao = new GtaoPass(eye, tier.slices, tier.steps, 1.25); if (tier.ao) this.composer.addPass(this.ao); this.haze = new VolumePass(eye, sun, tier.haze); this.composer.addPass(this.haze); this.taa = new TaaPass(eye, carry, 1.7); this.composer.addPass(this.taa);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.3, intensity: 0.7, radius: 0.72 }); const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }); grain.blendMode.opacity.value = 0.05;
    this.composer.addPass(new EffectPass(eye, this.split)); this.composer.addPass(new EffectPass(eye, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new VignetteEffect({ darkness: 0.5, offset: 0.3 }), grain));
  }
  /** Draws once with every pass on, so none is built in the middle of flying. */
  warm() { this.haze.enabled = true; this.taa.begin(); this.composer.render(0.016); this.taa.cut(); }
  /** The last step on a device that is still too slow: corner shading and haze go. */
  strip() { this.plain = true; this.ao.enabled = false; }
  render(dt: number) { this.haze.aim(); if (this.plain) this.haze.enabled = false; this.taa.begin(); this.composer.render(dt); }
  dispose() { this.composer.dispose(); }
}

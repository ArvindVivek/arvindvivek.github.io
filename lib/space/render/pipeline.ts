import { BlendFunction, BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import * as THREE from "three";
import type { SunLight } from "three/addons/lights/SunLight.js";
import { GtaoPass, TaaPass } from "./passes";
import { VolumePass } from "./volume";

export type Tier = { name: "high" | "mid" | "low"; ratio: number; shadow: number; pcss: number; slices: number; steps: number; reflect: number; haze: number };
/** What each kind of device gets. Tiers change looks, never how it plays. */
export const TIERS: Record<Tier["name"], Tier> = {
  high: { name: "high", ratio: 1.5, shadow: 2048, pcss: 20, slices: 2, steps: 6, reflect: 1024, haze: 22 },
  mid: { name: "mid", ratio: 1.25, shadow: 1536, pcss: 14, slices: 1, steps: 6, reflect: 768, haze: 14 },
  low: { name: "low", ratio: 1.4, shadow: 1024, pcss: 8, slices: 1, steps: 4, reflect: 512, haze: 8 },
};

/** Draw, occlude, steady, then light effects and film grain, in that order. */
export class Pipeline {
  readonly composer: EffectComposer; readonly taa: TaaPass; readonly bloom: BloomEffect; readonly haze: VolumePass; readonly split = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0003, 0.0003), radialModulation: true, modulationOffset: 0.3 });
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, carry: THREE.Object3D, sun: SunLight, tier: Tier) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }); this.composer.addPass(new RenderPass(scene, eye));
    this.composer.addPass(new GtaoPass(eye, tier.slices, tier.steps, 1.25)); this.haze = new VolumePass(eye, sun, tier.haze); this.composer.addPass(this.haze); this.taa = new TaaPass(eye, carry, 1.7); this.composer.addPass(this.taa);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.3, intensity: 0.7, radius: 0.72 }); const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }); grain.blendMode.opacity.value = 0.05;
    this.composer.addPass(new EffectPass(eye, this.split)); this.composer.addPass(new EffectPass(eye, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new VignetteEffect({ darkness: 0.5, offset: 0.3 }), grain));
  }
  /** Draws once with every pass on, so none is built in the middle of flying. */
  warm() { this.haze.enabled = true; this.taa.begin(); this.composer.render(0.016); this.taa.cut(); }
  render(dt: number) { this.haze.aim(); this.taa.begin(); this.composer.render(dt); }
  dispose() { this.composer.dispose(); }
}

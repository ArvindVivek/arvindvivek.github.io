import { ShaderChunk } from "three";

/**
 * PCSS: shadows are sharp where things touch and soften with distance, as under a real sun. Replaces three's hard ("basic")
 * shadow lookup, so the renderer must use BasicShadowMap. A light's `shadow.radius` is the widest blur, in shadow map pixels.
 */
const ORIGINAL = ShaderChunk.shadowmap_pars_fragment;
export function installPcss(samples: number) {
  const chunk = ORIGINAL, // always from three's own text, so another quality can be chosen later
    hard = /float depth = texture2D\( shadowMap, shadowCoord\.xy \)\.r;[\s\S]*?shadow = step\( shadowCoord\.z, depth \);\s*#endif/;
  if (!hard.test(chunk)) throw new Error("three changed its shadow shader; update pcss.ts");
  ShaderChunk.shadowmap_pars_fragment = chunk
    .replace("#ifdef USE_SHADOWMAP", /* glsl */ `#ifdef USE_SHADOWMAP
      uniform float pcssFrame;
      vec2 pcssDisk(int i, int n, float phi) { float r = sqrt((float(i) + .5) / float(n)), a = float(i) * 2.39996323 + phi; return vec2(cos(a), sin(a)) * r; }`)
    .replace(hard, /* glsl */ `
      float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853; vec2 texel = 1. / shadowMapSize;
      #if SUN_ATLAS
        texel.x *= .5;
      #endif
      float wide = max(shadowRadius, 1.), sum = 0., n = 0.;
      for (int i = 0; i < ${Math.ceil(samples / 2)}; i++) { float z = texture2D(shadowMap, shadowCoord.xy + pcssDisk(i, ${Math.ceil(samples / 2)}, phi) * texel * wide).r; if (z < shadowCoord.z) { sum += z; n += 1.; } }
      if (n > 0.) {
        float blur = clamp((shadowCoord.z - sum / n) * wide * 34., 1.1, wide); shadow = 0.;
        for (int i = 0; i < ${samples}; i++) shadow += step(shadowCoord.z, texture2D(shadowMap, shadowCoord.xy + pcssDisk(i, ${samples}, phi + 1.7) * texel * blur).r);
        shadow /= ${samples}.;
      }`)
    .replace("uniform float pcssFrame;", "").replace("#if SUN_ATLAS", "#if NUM_SUN_LIGHT_SHADOWS > 0");
}

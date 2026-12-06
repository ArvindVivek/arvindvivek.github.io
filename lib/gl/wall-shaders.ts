// Shaders for the Lobby wall (DESIGN.md §4). One instanced quad per tile, drawn in CSS px and
// mapped straight to clip space, so the camera never matters. Output is premultiplied alpha.
//
// Per-instance attributes:
//   aRect   x, y, w, h of the tile (CSS px, top-left origin)
//   aUv     u0, v0, u1, v1 of its atlas cell (v = 0 at the image top; ImageBitmap is not flipped)
//   aMeta   depth (0..1), part direction (-1 up, +1 down), row, unused
//   aAccent tile accent (linear 0..1 rgb, used raw like the atlas)
//   aDyn    lit (0..1), shadow (0..1), hover (0..1), unused

export const wallVertex = /* glsl */ `
attribute vec4 aRect;
attribute vec4 aUv;
attribute vec4 aMeta;
attribute vec3 aAccent;
attribute vec4 aDyn;

uniform vec2 uViewport;
uniform vec2 uPointerN;
uniform float uParallax;
uniform float uPartPx;
uniform float uMargin;

varying vec2 vLocal;
varying vec2 vHalf;
varying vec2 vWorld;
varying vec2 vCenter;
varying vec4 vUv;
varying vec3 vAccent;
varying vec4 vDyn;

void main() {
  float scale = 1.0 + 0.04 * aDyn.z;
  vec2 hs = aRect.zw * 0.5;
  vec2 center = aRect.xy + hs + uPointerN * aMeta.x * uParallax + vec2(0.0, aMeta.y * uPartPx);
  vec2 local = position.xy * (aRect.zw + 2.0 * uMargin);
  local.y = -local.y;
  vec2 px = center + local * scale;
  vLocal = local;
  vHalf = hs;
  vWorld = px;
  vCenter = center;
  vUv = aUv;
  vAccent = aAccent;
  vDyn = aDyn;
  gl_Position = vec4(px.x / uViewport.x * 2.0 - 1.0, 1.0 - px.y / uViewport.y * 2.0, 0.0, 1.0);
}
`;

export const wallFragment = /* glsl */ `
precision highp float;

uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uBeam;
uniform float uBeamOn;
uniform float uBeamR;
uniform float uBeamCore;
uniform vec3 uBeamTint;
uniform float uAmbient;
uniform float uRadius;
uniform vec3 uLine;

varying vec2 vLocal;
varying vec2 vHalf;
varying vec2 vWorld;
varying vec2 vCenter;
varying vec4 vUv;
varying vec3 vAccent;
varying vec4 vDyn;

float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float lit = vDyn.x;
  float shadowAmt = vDyn.y;
  float hover = vDyn.z;

  float d = sdRound(vLocal, vHalf, uRadius);
  float aa = max(fwidth(d), 0.0001) * 0.75;
  float inside = 1.0 - smoothstep(-aa, aa, d);

  // Atlas sample, inset half a texel so linear filtering never bleeds into the next cell.
  vec2 t = clamp(vLocal / (vHalf * 2.0) + 0.5, 0.0, 1.0);
  vec2 uv = clamp(mix(vUv.xy, vUv.zw, t), vUv.xy + uTexel * 0.5, vUv.zw - uTexel * 0.5);
  vec3 tex = texture2D(uTex, uv).rgb;

  // Night: ambient plus a warm beam with a smooth falloff from core to rim.
  float beam = (1.0 - smoothstep(uBeamCore, uBeamR, distance(vWorld, uBeam))) * uBeamOn;
  float beamAtTile = (1.0 - smoothstep(uBeamCore, uBeamR, distance(vCenter, uBeam))) * uBeamOn;
  vec3 night = tex * (uAmbient + beam * uBeamTint);
  // Diagonal glint (12% wide) slides across the tile as the beam passes it.
  float diag = (vLocal.x / vHalf.x + vLocal.y / vHalf.y * 0.5) / 3.0;
  float glintPos = clamp((uBeam.x - vCenter.x) / (vHalf.x * 6.0), -0.6, 0.6);
  float glint = (1.0 - smoothstep(0.0, 0.06, abs(diag - glintPos))) * 0.35 * beamAtTile;
  night += glint;
  // Unlit frames keep a 1px line so the wall reads as a wall in the dark.
  float border = smoothstep(-1.6, -0.6, d);
  night = mix(night, max(night, uLine), border);

  vec3 tileCol = mix(night, tex, lit);

  // Lit extras outside the frame: soft drop shadow (0 18px 40px -18px) and an accent halo on hover.
  float ds = sdRound(vLocal - vec2(0.0, 18.0), vHalf - 14.0, uRadius);
  float sA = 0.32 * (1.0 - smoothstep(-20.0, 22.0, ds)) * shadowAmt;
  float hA = hover * 0.6 * exp(-max(d, 0.0) / 9.0) * step(0.0, d);

  vec4 col = vec4(vec3(0.078, 0.075, 0.067) * sA, sA);
  col = vec4(vAccent * hA, hA) + col * (1.0 - hA);
  col = vec4(tileCol * inside, inside) + col * (1.0 - inside);
  gl_FragColor = col;
}
`;

// Dust motes: positions live in a 600px box that wraps around the beam, so every mote stays near
// the light and only the ones inside the beam are visible.
export const dustVertex = /* glsl */ `
attribute vec4 aSeed; // x0, y0 (0..600), size px, drift angle

uniform vec2 uViewport;
uniform vec2 uBeam;
uniform float uTime;
uniform float uDpr;
uniform float uBeamOn;
uniform float uBeamR;
uniform float uBeamCore;

varying float vA;

void main() {
  vec2 drift = vec2(cos(aSeed.w), sin(aSeed.w)) * 6.0 * uTime;
  drift += vec2(sin(uTime * 0.7 + aSeed.x), cos(uTime * 0.5 + aSeed.y)) * 3.0;
  vec2 rel = mod(aSeed.xy + drift - uBeam + 300.0, 600.0) - 300.0;
  vec2 px = uBeam + rel;
  vA = (1.0 - smoothstep(uBeamCore * 0.6, uBeamR, length(rel))) * 0.55 * uBeamOn;
  gl_PointSize = aSeed.z * uDpr;
  gl_Position = vec4(px.x / uViewport.x * 2.0 - 1.0, 1.0 - px.y / uViewport.y * 2.0, 0.0, 1.0);
}
`;

export const dustFragment = /* glsl */ `
precision mediump float;
uniform vec3 uBeamTint;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.2, 0.5, r)) * vA;
  gl_FragColor = vec4(uBeamTint * a, a);
}
`;

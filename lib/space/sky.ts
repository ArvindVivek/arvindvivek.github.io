import * as THREE from "three";
import { NOISE, STARS } from "./glsl";
import { SUN } from "./map";

const PASS = /* glsl */ `varying vec3 vDir; void main() { vDir = (modelMatrix * vec4(position, 0.)).xyz; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; }`;

/** Three skies. Flying through the Gate or the black hole moves you to the next. Colors are linear light. */
export type Sky = { deep: THREE.Vector3; veil: THREE.Vector3; core: THREE.Vector3; sun: THREE.Color; planet: THREE.Vector3; rim: THREE.Vector3; seed: number };
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SKIES: Sky[] = [
  { deep: v(0.0003, 0.0007, 0.0024), veil: v(0.0008, 0.0030, 0.0125), core: v(0.006, 0.016, 0.046), sun: new THREE.Color("#ffeed8"), planet: v(0.2, 0.29, 0.44), rim: v(0.1, 0.32, 1), seed: 0 },
  { deep: v(0.0016, 0.0007, 0.0012), veil: v(0.014, 0.0035, 0.004), core: v(0.075, 0.024, 0.011), sun: new THREE.Color("#ffd2a0"), planet: v(0.46, 0.27, 0.17), rim: v(1, 0.38, 0.13), seed: 3 },
  { deep: v(0.0002, 0.0012, 0.0014), veil: v(0.001, 0.0085, 0.009), core: v(0.015, 0.045, 0.036), sun: new THREE.Color("#f4f3e4"), planet: v(0.2, 0.36, 0.34), rim: v(0.12, 0.85, 0.66), seed: 7 },
];

/** Faint clouds of dust, painted once into a cube so they cost nothing per frame. */
export class Nebula {
  readonly target = new THREE.WebGLCubeRenderTarget(768, { type: THREE.HalfFloatType });
  private scene = new THREE.Scene(); private camera = new THREE.CubeCamera(0.1, 10, this.target);
  private material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { seed: { value: 0 }, deep: { value: v(0, 0, 0) }, veil: { value: v(0, 0, 0) }, core: { value: v(0, 0, 0) } },
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform float seed; uniform vec3 deep, veil, core; ${NOISE}
    void main() {
      vec3 d = normalize(vDir), p = d * 1.7 + seed * 11.3, warp = vec3(fbm(p * 1.6), fbm(p * 1.6 + 7.), fbm(p * 1.6 + 13.));
      float w = fbm(p + 1.5 * warp), band = exp(-pow(abs(dot(d, normalize(vec3(.35, .82, .45)))) * 2.6, 2.)), cloud = smoothstep(.42, .80, w) * (.35 + band), dark = smoothstep(.44, .66, fbm(p * 2.6 + warp * 1.2 + 8.));
      float dust = pow(clamp(vnoise(d * 95.) * band, 0., 1.), 5.) * (1. - dark);
      gl_FragColor = vec4(deep + veil * cloud * (1. - .85 * dark) + core * pow(clamp(cloud, 0., 1.), 3.) * .8 * (1. - dark) + veil * dust * 2.4, 1.);
    }` });
  constructor() { this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), this.material)); }
  paint(renderer: THREE.WebGLRenderer, s: Sky) { const u = this.material.uniforms; u.seed.value = s.seed; u.deep.value = s.deep; u.veil.value = s.veil; u.core.value = s.core; this.camera.update(renderer, this.scene); }
}

/** Everything too far to reach: dust clouds, stars, the sun, and a ringed planet found by following each ray, so its edge is always sharp. */
export function makeSky(nebula: THREE.CubeTexture) {
  const uniforms = { nebula: { value: nebula }, sun: { value: SUN }, sunColor: { value: new THREE.Color() }, tint: { value: v(0, 0, 0) }, rim: { value: v(0, 0, 0) }, time: { value: 0 }, eye: { value: v(0, 0, 0) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms, vertexShader: PASS,
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform samplerCube nebula; uniform vec3 sun, sunColor, tint, rim, eye; uniform float time; ${NOISE}${STARS}
    const float R = .185; const vec3 C = vec3(-.168, -.112, -.979), AXIS = vec3(.262, .934, .242);
    float ringAt(float r) { float x = r / R; if (x < 1.32 || x > 2.36) return 0.; float n = vnoise(vec3(x * 46., 3., 1.)) * .55 + vnoise(vec3(x * 170., 9., 4.)) * .45, gap = smoothstep(.012, .03, abs(x - 1.93)) * smoothstep(.006, .014, abs(x - 2.17)); return clamp((.18 + 1.1 * n * n) * gap * smoothstep(1.32, 1.44, x) * smoothstep(2.36, 2.3, x) * mix(.55, 1., smoothstep(1.5, 1.62, x)), 0., 1.); }
    void main() {
      vec3 d = normalize(vDir), o = eye * 2.5e-5 - C; float b = dot(o, d), c = dot(o, o) - R * R, h = b * b - c, hitP = 1e3; vec3 col = textureCube(nebula, vec3(-d.x, d.yz)).rgb; float open = 1.;
      if (h > 0. && b < 0.) {
        hitP = -b - sqrt(h); vec3 p = o + d * hitP, n = p / R; float ndl = dot(n, sun), lat = dot(n, AXIS); vec3 east = normalize(cross(AXIS, n)), q = vec3(lat * 7., atan(dot(n, vec3(0., 0., 1.)), dot(n, vec3(1., 0., 0.))) * 1.5 + time * .002, 0.);
        float swirl = fbm(n * 5. + 2.), band = fbm(vec3(lat * 15. + swirl * 1.7, swirl * 1.3, 4.)), fine = fbm(n * vec3(16., 46., 16.) + swirl * 4.); vec3 ground = tint * mix(.32, 1.1, smoothstep(.28, .72, band)) * (.72 + .56 * fine);
        float k = -dot(p, AXIS) / max(abs(dot(sun, AXIS)), 1e-3) * sign(dot(sun, AXIS)), shade = k > 0. ? 1. - .82 * ringAt(length(p + sun * k)) : 1.;
        float day = smoothstep(-.10, .62, ndl), edge = pow(clamp(1. + dot(n, d), 0., 1.), 4.);
        col = ground * sunColor * day * shade * 1.15 + rim * edge * smoothstep(-.24, .45, ndl) * 1.1 + ground * vec3(.02, .03, .05); open = 0.;
      } else if (b < 0.) { float miss = sqrt(max(dot(o, o) - b * b, 0.)); vec3 n = normalize(o - d * b); col += rim * exp(-(miss - R) * 260.) * smoothstep(-.30, .5, dot(n, sun)) * .55; }
      float t = -dot(o, AXIS) / dot(d, AXIS);
      if (t > 0. && t < hitP) { vec3 p = o + d * t; float a = ringAt(length(p)); if (a > 0.) { float sb = dot(p, sun), sh = sb * sb - dot(p, p) + R * R, lit = sb < 0. ? smoothstep(R * .16, 0., sh > 0. ? sqrt(sh) * .4 : 0.) : 1.; col = mix(col, (tint * .65 + .20) * mix(vec3(.50, .56, .68), vec3(.68, .60, .52), vnoise(vec3(length(p) / R * 9., 5., 2.))) * sunColor * (lit * .95 + .015) * (.65 + .55 * a), smoothstep(0., .4, a) * .97); open *= 1. - a; } }
      if (open > .01) { col += stars(d) * open; float s = dot(d, sun); col += sunColor * open * (smoothstep(.99990, .99996, s) * 90. + pow(clamp(s, 0., 1.), 900.) * 1.1 + pow(clamp(s, 0., 1.), 40.) * .035); }
      gl_FragColor = vec4(col, 1.);
    }` }));
  sky.renderOrder = -10; sky.frustumCulled = false; sky.onBeforeRender = (_r, _s, camera) => { sky.position.setFromMatrixPosition(camera.matrixWorld); sky.updateMatrixWorld(); sky.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, sky.matrixWorld); uniforms.eye.value.copy(sky.position); };
  return { sky, uniforms };
}

/** Specks around the flyer. They stretch with speed: the only speed effect there is. */
export function makeDust(count: number) {
  const at = new Float32Array(count * 6), side = new Float32Array(count * 2), size = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { const p = [0, 1, 2].map(() => (Math.random() - 0.5) * 80), s = 0.25 + Math.random() ** 3; for (let e = 0; e < 2; e++) { at.set(p, (i * 2 + e) * 3); side[i * 2 + e] = e; size[i * 2 + e] = s; } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("side", new THREE.BufferAttribute(side, 1)); g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const uniforms = { velocity: { value: new THREE.Vector3() }, middle: { value: new THREE.Vector3() } };
  const lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float side, size; uniform vec3 velocity, middle; varying float a; void main() { vec3 p = mod(position - middle + 40., 80.) - 40. + middle; float speed = length(velocity); p -= side * (velocity * .022 + vec3(.02, .01, 0.)); vec4 v = viewMatrix * vec4(p, 1.); a = smoothstep(1., 5., -v.z) * smoothstep(40., 18., -v.z) * size * (.07 + .6 * clamp(speed / 120., 0., 1.)) * (1. - side * .8); gl_Position = projectionMatrix * v; }`,
    fragmentShader: "varying float a; void main() { gl_FragColor = vec4(vec3(.62, .77, 1.) * a, 1.); }" }));
  lines.frustumCulled = false; return { lines, uniforms };
}

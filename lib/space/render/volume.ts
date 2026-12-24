import { Pass } from "postprocessing";
import * as THREE from "three";
import type { SunLight } from "three/addons/lights/SunLight.js";

export type Fog = { box: THREE.Matrix4; density: number; at: THREE.Vector3; radius: number; round: boolean };
export type Cone = { at: THREE.Vector3; dir: THREE.Vector3; color: THREE.Color; range: number; angle: number; power: number };
const FULL = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }";

/** Light made visible: inside a few boxes of thin haze, each ray gathers sunlight that is not in shadow, and the cones of lamps. Half size; the antialiasing pass after it smooths the steps. */
export class VolumePass extends Pass {
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private n = 0; private any = false; private march: THREE.ShaderMaterial; private add: THREE.ShaderMaterial; readonly fogs: Fog[] = []; readonly cones: Cone[] = [];
  private u = { depth: { value: null as THREE.Texture | null }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, box: { value: new THREE.Matrix4() }, density: { value: 0 }, round: { value: 0 }, sun: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, shadow: { value: null as THREE.Texture | null }, near: { value: new THREE.Matrix4() }, far: { value: new THREE.Matrix4() }, turn: { value: 0 }, cones: { value: 0 }, coneAt: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, coneDir: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -1, 0, 0.9)) }, coneColor: { value: [0, 1, 2].map(() => new THREE.Vector3()) } };
  constructor(private view: THREE.PerspectiveCamera, private light: SunLight, steps: number) {
    super("Volume"); this.needsDepthTexture = true;
    this.march = new THREE.ShaderMaterial({ uniforms: this.u, defines: { STEPS: steps }, vertexShader: FULL, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D depth, shadow; uniform mat4 inv, box, near, far; uniform vec3 eye, sun, sunColor, coneColor[3]; uniform vec4 coneAt[3], coneDir[3]; uniform float density, turn, round; uniform int cones;
      float lit(vec3 p) { vec3 s = (near * vec4(p, 1.)).xyz; if (s.x < .003 || s.x > .497 || s.y < .005 || s.y > .995 || s.z > 1.) { s = (far * vec4(p, 1.)).xyz; if (s.x < .503 || s.x > .997 || s.y < .005 || s.y > .995 || s.z > 1.) return 1.; } return step(s.z - .0012, texture2D(shadow, s.xy).r); }
      void main() {
        float z = texture2D(depth, vUv).r; vec4 h = inv * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 end = h.xyz / h.w, dir = end - eye; float far_ = length(dir); dir /= far_;
        vec3 o = (box * vec4(eye, 1.)).xyz, d = mat3(box) * dir, a = (-1. - o) / d, b = (1. - o) / d, lo = min(a, b), hi = max(a, b); float t0 = max(max(max(lo.x, lo.y), lo.z), 0.), t1 = min(min(min(hi.x, hi.y), hi.z), far_); if (t1 <= t0) { gl_FragColor = vec4(0.); return; }
        float jump = (t1 - t0) / float(STEPS), n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + turn * 5.588238, vec2(.06711056, .00583715)))), c = dot(dir, sun), phase = .35 + 1.6 * pow(clamp(.5 + .5 * c, 0., 1.), 6.); vec3 sum = vec3(0.);
        for (int i = 0; i < STEPS; i++) { float t = t0 + (float(i) + n) * jump; vec3 p = eye + dir * t, q = o + d * t; vec3 e = smoothstep(vec3(1.), vec3(.72), abs(q)); float w = mix(e.x * e.y * e.z, smoothstep(.98, .8, length(q)), round); sum += sunColor * (lit(p) * phase * w);
          for (int k = 0; k < cones; k++) { vec3 to = p - coneAt[k].xyz; float r = length(to), a = dot(to / max(r, .01), coneDir[k].xyz); sum += coneColor[k] * (smoothstep(coneDir[k].w, mix(coneDir[k].w, 1., .6), a) * w * clamp(1. - r / coneAt[k].w, 0., 1.) / (1. + r * r * .02)); } }
        gl_FragColor = vec4(sum * jump * density, 1.);
      }` });
    this.add = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, fog: { value: this.half.texture } }, vertexShader: FULL, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fragmentShader: "varying vec2 vUv; uniform sampler2D map, fog; void main() { vec4 c = texture2D(map, vUv); vec2 px = 1. / vec2(textureSize(fog, 0)); vec3 f = vec3(0.); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) f += texture2D(fog, vUv + (vec2(x, y) - .5) * px * 1.5).rgb * .25; gl_FragColor = vec4(c.rgb + f, c.a); }" });
  }
  override setDepthTexture(t: THREE.Texture) { this.u.depth.value = t; }
  override setSize(w: number, h: number) { this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
  /** Picks the haze the camera is in or near. With none, the pass does nothing. */
  aim() { let best: Fog | null = null, least = 1; for (const f of this.fogs) { const d = f.at.distanceTo(this.view.position) / (f.radius * 5); if (d < least) { least = d; best = f; } } this.any = !!best; this.enabled = this.any; if (!best) return; this.u.box.value.copy(best.box); this.u.density.value = best.density; this.u.round.value = best.round ? 1 : 0; const c = this.cones.filter((k) => k.power > 0.01 && k.at.distanceTo(best.at) < best.radius * 1.5).slice(0, 3); this.u.cones.value = c.length; c.forEach((k, i) => { this.u.coneAt.value[i].set(k.at.x, k.at.y, k.at.z, k.range); this.u.coneDir.value[i].set(k.dir.x, k.dir.y, k.dir.z, Math.cos(k.angle)); this.u.coneColor.value[i].set(k.color.r, k.color.g, k.color.b).multiplyScalar(k.power); }); }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    const u = this.u, s = this.light.shadow; u.inv.value.multiplyMatrices(this.view.matrixWorld, this.view.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(this.view.matrixWorld); u.sun.value.copy(this.light.position).normalize(); u.sunColor.value.copy(this.light.color).multiplyScalar(this.light.intensity); u.shadow.value = s.map?.depthTexture ?? null; u.near.value.copy(s.getMatrix(0)); u.far.value.copy(s.getMatrix(1)); u.turn.value = this.n = (this.n + 1) % 8;
    this.fullscreenMaterial = this.march; r.setRenderTarget(this.half); r.render(this.scene, this.camera); this.add.uniforms.map.value = input.texture; this.fullscreenMaterial = this.add; r.setRenderTarget(this.renderToScreen ? null : output); r.render(this.scene, this.camera);
  }
  override dispose() { super.dispose(); this.half.dispose(); this.march.dispose(); this.add.dispose(); }
}

import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { Solid } from "./flight";
import { NOISE } from "./glsl";
import { HOLE, PLACES } from "./map";
import { plain } from "./models";

/** The Gate's skin of light: two layers of threads carried along a painted flow, each fading out before it stretches too far. */
export function makeFilm(flow: THREE.Texture, energy: THREE.Texture) {
  const uniforms = { flow: { value: flow }, energy: { value: energy }, time: { value: 0 }, near: { value: 0 }, gold: { value: 0 }, hit: { value: new THREE.Vector3(0, 0, 1e3) } };
  return new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vAt; uniform sampler2D flow, energy; uniform float time, near, gold; uniform vec3 hit; 
    float threads(vec2 uv, vec2 way, float p, float turn) { vec2 q = uv * 3.1 - way * (p - .5) * .75 + turn * .37; return texture2D(energy, q).r * texture2D(energy, q * 2.3 + .4).r; }
    void main() {
      vec2 c = vUv * 2. - 1.; float r = length(c); if (r > 1.) discard; vec4 f = texture2D(flow, vUv); vec2 way = f.rg * 2. - 1.; float t = time * .16 + f.b, a = fract(t), b = fract(t + .5);
      float e = threads(vUv, way, a, floor(t)) * (1. - abs(a * 2. - 1.)) + threads(vUv, way, b, floor(t + .5) + 7.) * (1. - abs(b * 2. - 1.)), rim = smoothstep(.35, 1., r), wave = distance(vec2(vUv * 2. - 1.), hit.xy) * 6. - hit.z * 5., ring = exp(-wave * wave * 3.) * exp(-hit.z * 1.2);
      vec3 cold = mix(vec3(.05, .16, .62), vec3(.55, .80, 1.25), clamp(e * 2.2, 0., 1.)), warm = mix(vec3(.62, .22, .03), vec3(1.4, .85, .32), clamp(e * 2.2, 0., 1.)); vec3 col = mix(cold, warm, gold);
      float glow = pow(clamp(e * 2.4, 0., 1.), 1.7) * (.16 + 1.5 * rim * rim) + pow(clamp(r, 0., 1.), 22.) * 1.6 + ring * 1.5; gl_FragColor = vec4(col * glow * (.55 + .9 * near), 1.);
    }` });
}

/** Still water that mirrors what stands over it. `drops` are rings spreading from where a leaf fell: x, z, age in seconds. */
export function makePool(rx: number, ry: number, width: number) {
  const g = new THREE.CircleGeometry(1, 96); g.scale(rx, ry, 1); const drops = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 99));
  const pool = new Reflector(g, { textureWidth: width, textureHeight: Math.round(width * 0.625), clipBias: 0.01, multisample: 0, shader: { name: "Pool", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, wash: { value: 0 }, lamp: { value: 0 }, drops: { value: drops } },
    vertexShader: "uniform mat4 textureMatrix; varying vec4 vM; varying vec3 vW; varying vec2 vP; void main() { vP = position.xy; vM = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float time, wash, lamp; uniform vec3 drops[12]; varying vec4 vM; varying vec3 vW; varying vec2 vP; ${NOISE}
    void main() {
      vec2 n = (vec2(vnoise(vec3(vP * 1.4, time * .22)), vnoise(vec3(vP * 1.4 + 31., time * .22))) - .5) * (.006 + .11 * wash) + (vec2(vnoise(vec3(vP * 6., time)), vnoise(vec3(vP * 6. + 9., time))) - .5) * .09 * wash;
      for (int i = 0; i < 12; i++) { vec2 d = vP - drops[i].xy; float r = length(d), age = drops[i].z, front = r - age * 1.1; if (age > 0. && age < 9.) n += d / max(r, .05) * sin(front * 9.) * exp(-front * front * 1.8) * exp(-age * .5) * .05; }
      vec3 eye = normalize(cameraPosition - vW); float up = clamp(eye.y + 0., .0, 1.), fresnel = .03 + .97 * pow(1. - up, 5.); vec4 uv = vM; uv.xy += n * uv.w; vec3 mirror = min(texture2DProj(tDiffuse, uv).rgb, vec3(24.));
      vec3 deep = vec3(.0015, .004, .008) + vec3(1., .5, .13) * lamp * .045 * (.6 + .4 * vnoise(vec3(vP * .8, time * .3))); gl_FragColor = vec4(mix(deep, mirror, clamp(fresnel * 1.15 + .30, 0., 1.)), 1.);
    }` } });
  return { pool, drops, uniforms: (pool.material as THREE.ShaderMaterial).uniforms };
}

type Rock = { at: THREE.Vector3; size: number; q: THREE.Quaternion; axis: THREE.Vector3; speed: number; shape: number; lod: number; id: number };
/** A river of rock from past the Relay, round the Garden, to the black hole, where it thins and stretches. */
export class Belt {
  readonly mesh: THREE.BatchedMesh; readonly solids: Solid[] = []; private rocks: Rock[] = []; private ids: number[][] = []; private next = 0; private m = new THREE.Matrix4(); private s = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(file: THREE.Object3D, material: THREE.Material, count: number) {
    file.updateMatrixWorld(true); const shapes: THREE.BufferGeometry[][] = []; file.traverse((o) => { const k = o.name.match(/^r(\d)_LOD(\d)$/); if (k) o.traverse((c) => { if (c instanceof THREE.Mesh) (shapes[+k[1]] ??= [])[+k[2]] = plain(c); }); });
    const all = shapes.flat(), verts = all.reduce((n, g) => n + g.getAttribute("position").count, 0), index = all.reduce((n, g) => n + g.index!.count, 0); this.mesh = new THREE.BatchedMesh(count, verts, index, material); this.mesh.sortObjects = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.ids = shapes.map((l) => l.map((g) => this.mesh.addGeometry(g)));
    let seed = 23; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, hole = new THREE.Vector3(...PLACES.hole.at), garden = new THREE.Vector3(...PLACES.garden.at), path = new THREE.CatmullRomCurve3([[560, 60, -500], [585, 20, -690], [520, 40, -930], [690, 190, -1090], [960, 470, -1210], [1270, 730, -1270], [1430, 850, -1300]].map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i < count; i++) {
      const t = r() ** 0.8, wide = THREE.MathUtils.lerp(120, 34, t), at = path.getPoint(t).add(new THREE.Vector3((r() + r() - 1) * wide, (r() + r() - 1) * wide * 0.55, (r() + r() - 1) * wide)); let size = 0.8 + 33 * r() ** 9 + 4 * r() ** 3; if (at.distanceTo(garden) < 125 + size) at.sub(garden).setLength(130 + size + r() * 40).add(garden); if (at.distanceTo(hole) < 600) size *= 0.5;
      const k: Rock = { at, size, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), speed: (0.02 + r() * 0.1) / Math.sqrt(size), shape: i % shapes.length, lod: 2, id: 0 }; k.id = this.mesh.addInstance(this.ids[k.shape][2] ?? this.ids[k.shape][0]); this.rocks.push(k); this.set(k); if (size > 3 && at.distanceTo(hole) > HOLE.radius * 6) this.solids.push({ kind: "sphere", at, radius: size * 0.86 });
    }
  }
  private set(k: Rock) { this.mesh.setMatrixAt(k.id, this.m.compose(k.at, k.q, this.s.setScalar(k.size))); }
  update(eye: THREE.Vector3, time: number) { for (let i = 0; i < 90; i++) { const k = this.rocks[(this.next = (this.next + 1) % this.rocks.length)], far = eye.distanceTo(k.at) / k.size, lod = far < 8 ? 0 : far < 40 ? 1 : 2; if (lod !== k.lod && this.ids[k.shape][lod] !== undefined) { k.lod = lod; this.mesh.setGeometryIdAt(k.id, this.ids[k.shape][lod]); } } for (const k of this.rocks) if (eye.distanceToSquared(k.at) < 32400) { this.q.copy(k.q); k.q.setFromAxisAngle(k.axis, time * k.speed).multiply(this.q); this.set(k); k.q.copy(this.q); } }
}

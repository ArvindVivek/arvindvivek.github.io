import * as THREE from "three";
import { NOISE } from "./glsl";

/** `at` and `dir` are in the space of `on`, the bone or part the nozzle sits on. */
export type Nozzle = { on: THREE.Object3D; at: THREE.Vector3; dir: THREE.Vector3; size: number; length: number };

/** The suit's jets: a hot cone per nozzle with shock rings, and exhaust that swirls away along a flow field. All motion runs on the graphics chip. */
export class Thrusters {
  readonly group = new THREE.Group(); readonly power: number[]; readonly light = new THREE.PointLight(0x7fb4ff, 0, 9, 1.8);
  private shown: number[]; private jets: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private heat: THREE.InstancedBufferAttribute; private smoke: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private next = 0; private owed: number[]; private p = new THREE.Vector3(); private d = new THREE.Vector3(); private s = new THREE.Vector3(); private q = new THREE.Quaternion(); private m = new THREE.Matrix4(); private static DOWN = new THREE.Vector3(0, -1, 0);

  constructor(private nozzles: Nozzle[], private count: number) {
    this.power = nozzles.map(() => 0); this.shown = nozzles.map(() => 0); this.owed = nozzles.map(() => 0);
    const cone = new THREE.CylinderGeometry(1, 0.12, 1, 20, 24, true); cone.translate(0, -0.5, 0); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(nozzles.length), 1); cone.setAttribute("heat", this.heat);
    this.jets = new THREE.InstancedMesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */ `attribute float heat; uniform float time; varying float y, h; varying vec3 n, e; void main() { y = -position.y; h = heat; vec3 p = position; p.xz *= 1. + .10 * sin(y * 30. - time * 60. + float(gl_InstanceID)) * y; vec4 v = modelViewMatrix * instanceMatrix * vec4(p, 1.); n = normalize(normalMatrix * mat3(instanceMatrix) * normal); e = normalize(-v.xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying float y, h; varying vec3 n, e; void main() { float up = clamp(1. - y, 0., 1.), core = pow(clamp(abs(dot(normalize(n), e)), 0., 1.), 2.2), rings = .72 + .5 * pow(clamp(.5 + .5 * cos(y * 34.), 0., 1.), 4.) * up;
        vec3 c = mix(vec3(.05, .20, 1.), vec3(.75, .92, 1.25), up * up * core); gl_FragColor = vec4(c * core * pow(up, 1.5) * rings * h * smoothstep(.06, .2, h) * 7., 1.); }` }), nozzles.length);
    this.jets.frustumCulled = false; this.jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry(); for (const [n, k] of [["position", 3], ["speed", 3], ["born", 2]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(count * k).fill(n === "born" ? -1e3 : 0), k).setUsage(THREE.DynamicDrawUsage));
    this.smoke = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, scale: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec3 speed; attribute vec2 born; uniform float time, scale; varying float l; ${NOISE}
        vec3 flow(vec3 p) { float e = .35; vec3 a = vec3(vnoise(p), vnoise(p + 19.), vnoise(p + 47.)), x = vec3(vnoise(p + vec3(e, 0, 0)), vnoise(p + 19. + vec3(e, 0, 0)), vnoise(p + 47. + vec3(e, 0, 0))) - a, y = vec3(vnoise(p + vec3(0, e, 0)), vnoise(p + 19. + vec3(0, e, 0)), vnoise(p + 47. + vec3(0, e, 0))) - a, z = vec3(vnoise(p + vec3(0, 0, e)), vnoise(p + 19. + vec3(0, 0, e)), vnoise(p + 47. + vec3(0, 0, e))) - a; return vec3(y.z - z.y, z.x - x.z, x.y - y.x) / e; }
        void main() { float age = time - born.x, life = .55 + born.y * 1.1; l = 1. - age / life; if (l <= 0. || age < 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
          vec3 p = position + speed * (1. - exp(-age * 2.6)) / 2.6; p += flow(p * 1.3 + vec3(0., time * .15, 0.)) * age * age * .55; vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(scale * mix(.42, .05, l * l) / max(-v.z, .1), 1., 260.); gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying float l; void main() { float d = length(gl_PointCoord - .5) * 2., k = clamp(1. - d, 0., 1.), a = clamp(l, 0., 1.); gl_FragColor = vec4(mix(vec3(.015, .05, .20), vec3(.5, .85, 1.9), a * a * a) * a * k * k * .30, 1.); }` }));
    this.smoke.frustumCulled = false; this.group.add(this.jets, this.smoke, this.light);
  }
  /** Puffs waiting to leave each jet. For tests. */
  get waiting() { return this.owed; }
  /** `scale` turns meters at 1 m away into pixels. */
  resize(scale: number) { this.smoke.material.uniforms.scale.value = scale; }

  update(dt: number, time: number, velocity: THREE.Vector3) {
    let total = 0; this.p.set(0, 0, 0); const mid = this.light.position.set(0, 0, 0), g = this.smoke.geometry.attributes, pos = g.position as THREE.BufferAttribute, speed = g.speed as THREE.BufferAttribute, born = g.born as THREE.BufferAttribute, first = this.next, most = Math.ceil(this.count / 8 / this.nozzles.length); let made = 0; // each jet has its own share: with one for all, the first took everything on a slow frame and the others left no trail
    this.nozzles.forEach((n, i) => {
      const h = (this.shown[i] = THREE.MathUtils.damp(this.shown[i], this.power[i], this.power[i] > this.shown[i] ? 14 : 7, dt)); this.heat.setX(i, h);
      n.on.updateWorldMatrix(true, false); this.p.copy(n.at).applyMatrix4(n.on.matrixWorld); this.d.copy(n.dir).transformDirection(n.on.matrixWorld); this.q.setFromUnitVectors(Thrusters.DOWN, this.d);
      this.m.compose(this.p, this.q, this.s.set(n.size, Math.max(n.length * h, 1e-3), n.size)); this.jets.setMatrixAt(i, this.m); if (h < 0.02) return; mid.addScaledVector(this.p, h); total += h;
      this.owed[i] = Math.min(this.owed[i] + h * dt * 260 * (n.size / 0.06), most); while (this.owed[i] >= 1) {
        this.owed[i]--; made++; const k = this.next; this.next = (this.next + 1) % this.count; const along = Math.random() * n.length * h * 0.7, back = Math.random() * dt; const jitter = () => (Math.random() - 0.5) * (0.5 + h);
        pos.setXYZ(k, this.p.x + this.d.x * along - velocity.x * back, this.p.y + this.d.y * along - velocity.y * back, this.p.z + this.d.z * along - velocity.z * back);
        speed.setXYZ(k, velocity.x * 0.55 + this.d.x * 7 * h + jitter(), velocity.y * 0.55 + this.d.y * 7 * h + jitter(), velocity.z * 0.55 + this.d.z * 7 * h + jitter()); born.setXY(k, time - back, Math.random());
      }
    });
    if (total) mid.divideScalar(total); this.light.intensity = Math.min(total, 5) * 3.2; this.jets.instanceMatrix.needsUpdate = this.heat.needsUpdate = true; this.jets.material.uniforms.time.value = this.smoke.material.uniforms.time.value = time;
    if (made) for (const a of [pos, speed, born]) { a.clearUpdateRanges(); if (first + made <= this.count) a.addUpdateRange(first * a.itemSize, made * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.jets.geometry.dispose(); this.jets.material.dispose(); this.smoke.geometry.dispose(); this.smoke.material.dispose(); }
}

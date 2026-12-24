import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { NOISE } from "./glsl";
import { SUN } from "./map";

const SPEED = 2.1, STEP = 1 / 60, DROPS = 8, SPRAY = 700, FALL = 6.5; // waves cross the pool in about 9 s; the Garden's own pull is two thirds of Earth's, so spray hangs a little
/** How deep a standing body's column reaches at a point: he is 1.05 m from middle to feet and about 0.45 m wide. */
const COLUMN = /* glsl */ `float column(vec4 b, vec2 p) { return max(0., b.w - b.z) * exp(-dot(p - b.xy, p - b.xy) * 6.); }`;

/** The Garden's pool: a sheet of water moved by a wave equation on the graphics chip. Whatever goes in pushes water aside, waves run out, bounce off the rim and cross;
 *  the surface mirrors what stands over it and bends the view of the basin below. Its own space: x and y along the water, z up, middle at 0. */
export class Water {
  readonly pool: Reflector; readonly spray: THREE.Points; readonly uniforms: Record<string, THREE.IUniform>; readonly drops: THREE.Vector3[] = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 99));
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private quad: FullScreenQuad; private sim: THREE.ShaderMaterial; private queue: THREE.Vector4[] = []; private due = 0; private quiet = 0; private at = new Float32Array(SPRAY * 3); private go = new Float32Array(SPRAY * 3); private size = new Float32Array(SPRAY); private next = 0; private alive = 0; private body = new THREE.Vector4(0, 0, 9, 1.05);

  constructor(readonly rx: number, readonly ry: number, width: number, cells: number) {
    const w = cells, h = Math.round((cells * ry) / rx), cell = (2 * rx) / w, make = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.a = make(); this.b = make();
    this.sim = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null }, cell: { value: new THREE.Vector2(1 / w, 1 / h) }, box: { value: new THREE.Vector2(rx, ry) }, k: { value: Math.min(0.45, ((SPEED * STEP) / cell) ** 2) }, was: { value: new THREE.Vector4(0, 0, 9, 1.05) }, now: { value: new THREE.Vector4(0, 0, 9, 1.05) }, wash: { value: new THREE.Vector4() }, drops: { value: Array.from({ length: DROPS }, () => new THREE.Vector4()) }, time: { value: 0 } },
      vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: /* glsl */ `varying vec2 u; uniform sampler2D s; uniform vec2 cell, box; uniform float k, time; uniform vec4 was, now, wash, drops[${DROPS}]; ${NOISE} ${COLUMN}
      float side(vec2 q, float own) { vec2 e = q * 2. - 1.; return dot(e, e) > 1. ? own : texture2D(s, q).r; } // the rim throws waves back
      void main() { vec2 e = u * 2. - 1.; if (dot(e, e) > 1.) { gl_FragColor = vec4(0.); return; } vec2 c = texture2D(s, u).rg, p = e * box;
        float sum = side(u + vec2(cell.x, 0.), c.r) + side(u - vec2(cell.x, 0.), c.r) + side(u + vec2(0., cell.y), c.r) + side(u - vec2(0., cell.y), c.r), v = (c.g + (sum - 4. * c.r) * k) * .9965, h = c.r;
        h += (column(was, p) - column(now, p)) * .28; vec2 d = p - wash.xy; float near = exp(-dot(d, d) / max(wash.w * wash.w, .01)); v -= wash.z * near * (.35 + 1.3 * vnoise(vec3(p * 3.1, time * 7.))) * .0003; v += wash.z * exp(-pow(length(d) - wash.w * 1.5, 2.) * 3.) * (vnoise(vec3(p * 5., time * 9.)) - .5) * .005; // pressure, and the ragged ring where the blast runs out
        for (int i = 0; i < ${DROPS}; i++) { vec2 o = p - drops[i].xy; h += drops[i].w * exp(-dot(o, o) / max(drops[i].z * drops[i].z, 1e-4)); }
        h = clamp((h + v) * .9992, -.4, .4); gl_FragColor = vec4(h, clamp(v, -.2, .2), 0., 1.); }` }); this.quad = new FullScreenQuad(this.sim);
    const g = new THREE.RingGeometry(0.0005, 1, 160, 72); g.scale(rx, ry, 1);
    this.pool = new Reflector(g, { textureWidth: width, textureHeight: Math.round(width * 0.625), clipBias: 0.01, multisample: 0, shader: { name: "Pool", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, waves: { value: null }, cell: { value: new THREE.Vector2(1 / w, 1 / h) }, box: { value: new THREE.Vector2(rx, ry) }, eye: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3() }, time: { value: 0 }, wash: { value: 0 }, lamp: { value: 0 } },
      vertexShader: /* glsl */ `uniform mat4 textureMatrix; uniform sampler2D waves; uniform vec2 box; varying vec4 vM; varying vec3 vP; void main() { vec2 e = position.xy / box; float h = texture2D(waves, e * .5 + .5).r * smoothstep(1., .95, length(e)); vP = vec3(position.xy, h); vM = textureMatrix * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }`,
      fragmentShader: /* glsl */ `uniform sampler2D tDiffuse, waves; uniform float time, wash, lamp; uniform vec2 box, cell; uniform vec3 eye, sun; varying vec4 vM; varying vec3 vP; ${NOISE}
      float high(vec2 p) { return texture2D(waves, p / box * .5 + .5).r; }
      float bed(vec2 p) { float e = length(p / box); return e > 1. ? 9. : length(p / (box - .66)) > 1. ? -.51 : -1.2; }
      void main() {
        vec2 d = cell * box * 2., q = vP.xy; float l = high(q - vec2(d.x, 0.)), r = high(q + vec2(d.x, 0.)), b = high(q - vec2(0., d.y)), t = high(q + vec2(0., d.y)), rim = smoothstep(1., .95, length(q / box));
        vec2 slope = vec2(r - l, t - b) / (2. * d) * rim; float steep = length(slope); slope += (vec2(vnoise(vec3(q * 1.6, time * .35)), vnoise(vec3(q * 1.6 + 31., time * .35))) - .5) * .02 + (vec2(vnoise(vec3(q * 9., time * 1.7)), vnoise(vec3(q * 9. + 9., time * 1.7))) - .5) * (.012 + .10 * wash + .12 * min(steep, 1.));
        vec3 n = normalize(vec3(-slope, 1.)), v = normalize(eye - vP); float up = clamp(dot(n, v), .02, 1.), fresnel = .02 + .98 * pow(1. - up, 5.);
        vec4 uv = vM; uv.xy += n.xy * .24 * uv.w; vec3 mirror = min(texture2DProj(tDiffuse, uv).rgb, vec3(24.));
        // Below: bend the view, walk it down to the basin, light what it meets.
        vec3 way = refract(-v, n, .75), at = vP; float gone = 0.; for (int i = 0; i < 16; i++) { at += way * .11; gone += .11; if (at.z < bed(at.xy)) break; }
        vec2 z = d * 1.5; float mid = high(at.xy), lap = high(at.xy + vec2(z.x, 0.)) + high(at.xy - vec2(z.x, 0.)) + high(at.xy + vec2(0., z.y)) + high(at.xy - vec2(0., z.y)) - 4. * mid; // a crest gathers light on the floor, a trough spreads it
        float web = 1. - abs(vnoise(vec3(at.xy * 1.9 + slope, time * .5)) + vnoise(vec3(at.xy * 3.7 - 5., time * .7)) - 1.) * 2.2, light = pow(clamp(web, 0., 1.), 5.) * .5 + clamp(-lap * 26., -.4, 2.5) * smoothstep(.97, .90, length(at.xy / box));
        vec3 stone = vec3(.034, .048, .064) * (.55 + .5 * vnoise(vec3(at.xy * 2.3, 3.)) + .3 * vnoise(vec3(at.xy * 11., 5.))), low = stone * (.35 + max(light, -.3)) * vec3(1., .93, .82);
        float a = atan(at.y / box.y, at.x / box.x) / 6.28318 * 20. - .5; vec3 gold = vec3(1., .52, .14) * lamp; for (int i = 0; i < 2; i++) { float j = (floor(a) + float(i) + .5) / 20. * 6.28318; vec3 o = at - vec3(cos(j) * (box.x - .66), sin(j) * (box.y - .66), -.8); float o2 = dot(o, o); low += gold * (stone * 1.5 / (o2 + .10) + 1.6 * exp(-o2 * 60.)); }
        float deep = gone - at.z; low = low * exp(-deep * vec3(.55, .16, .10)) + (vec3(.0010, .0055, .0095) + gold * .003) * (1. - exp(-deep * .8));
        float foam = smoothstep(.45, 1.3, steep) * smoothstep(.35, .75, vnoise(vec3(q * 13., time * 2.)));
        float glint = pow(max(dot(reflect(-v, n), sun), 0.), 700.) * 9.; float share = clamp(fresnel * 1.05 + .10, 0., 1.); vec3 c = mix(low, mirror, share) + vec3(1., .9, .75) * glint * smoothstep(.01, .06, steep) + foam * vec3(.20, .24, .28);
        gl_FragColor = vec4(c, 1. - (1. - share) * (1. - foam) * .45 * exp(-gone * .5)); // a little of what is really down there shows through: his legs
      }` } });
    this.uniforms = (this.pool.material as THREE.ShaderMaterial).uniforms; (this.pool.material as THREE.ShaderMaterial).transparent = true; this.pool.userData.soft = true;
    const s = new THREE.BufferGeometry(); this.at.fill(-99); s.setAttribute("position", new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage)); s.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.spray = new THREE.Points(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { scale: { value: 1 } },
      vertexShader: "attribute float size; uniform float scale; varying float dim; void main() { vec4 v = modelViewMatrix * vec4(position, 1.); float px = scale * size / max(-v.z, .1); dim = min(px / 1.6, 1.); gl_PointSize = clamp(px, 1.6, 60.); gl_Position = position.z < -9. ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }",
      fragmentShader: /* glsl */ `varying float dim; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; float z = sqrt(1. - r), rim = pow(1. - z, 2.), spot = pow(clamp(dot(vec3(p.x, -p.y, z), normalize(vec3(-.5, .75, .6))), 0., 1.), 40.); gl_FragColor = vec4(vec3(.30, .38, .44) * (.5 + .5 * -p.y) + vec3(.45, .58, .70) * rim + vec3(2.2, 2., 1.7) * spot, min(.62 + .3 * rim + spot, 1.) * smoothstep(1., .8, r) * dim); }` })); this.spray.frustumCulled = false; this.spray.renderOrder = 4; this.pool.add(this.spray);
  }
  within(x: number, y: number, grow = 0) { return Math.hypot(x / (this.rx + grow), y / (this.ry + grow)) < 1; }
  /** Told when a drop lands: its size, 0 to 1. */
  heard: ((size: number) => void) | null = null;
  /** A small push on the water: below 0 dents it. */
  drop(x: number, y: number, radius: number, high: number) { if (this.queue.length < 40 && this.within(x, y)) { this.queue.push(new THREE.Vector4(x, y, radius, high)); this.quiet = 0; } }
  /** Throws up water where something broke the surface. */
  splash(x: number, y: number, power: number, along = 0, across = 0) {
    const n = Math.min(220, Math.round(power * 40)); for (let i = 0; i < n; i++) { const k = this.next, a = Math.random() * 6.283, r = 0.25 + Math.random() * 0.4, out = (0.4 + Math.random()) * power * 0.42; this.next = (this.next + 1) % SPRAY; this.at.set([x + Math.cos(a) * r, y + Math.sin(a) * r, 0.03], k * 3); this.go.set([Math.cos(a) * out + along * (0.2 + Math.random() * 0.4), Math.sin(a) * out + across * (0.2 + Math.random() * 0.4), (0.5 + Math.random() ** 2 * 1.3) * Math.min(power, 5)], k * 3); this.size[k] = 0.02 + Math.random() ** 3 * 0.09; }
    if (n) { (this.spray.geometry.attributes.size as THREE.BufferAttribute).needsUpdate = true; this.alive = 3; }
  }
  /** `him`: where his middle is, in the water's own space. `wash` is how hard his jets blow down, 0 to 1. */
  update(renderer: THREE.WebGLRenderer, camera: THREE.Camera, dt: number, him: THREE.Vector3, wash: number) {
    const u = this.sim.uniforms, inside = this.within(him.x, him.y) && him.z < 1.05 && him.z > -2; this.quiet = wash > 0.01 || inside ? 0 : this.quiet + dt; this.uniforms.time.value += dt; this.pool.worldToLocal((this.uniforms.eye.value as THREE.Vector3).copy(camera.position)); (this.uniforms.sun.value as THREE.Vector3).copy(SUN).normalize().transformDirection(this.pool.matrixWorld.clone().invert());
    if (this.quiet < 25) { // still water costs nothing
      this.due = Math.min(this.due + dt, STEP * 3); const target = renderer.getRenderTarget();
      while (this.due >= STEP) { this.due -= STEP; u.s.value = this.a.texture; u.time.value = this.uniforms.time.value; (u.was.value as THREE.Vector4).copy(this.body); this.body.set(him.x, him.y, inside ? him.z : 9, 1.05); (u.now.value as THREE.Vector4).copy(this.body); (u.wash.value as THREE.Vector4).set(him.x, him.y, wash, 0.7 + Math.max(him.z, 0) * 0.28); (u.drops.value as THREE.Vector4[]).forEach((d) => { const q = this.queue.shift(); if (q) d.copy(q); else d.set(0, 0, 1, 0); }); renderer.setRenderTarget(this.b); this.quad.render(renderer); [this.a, this.b] = [this.b, this.a]; }
      renderer.setRenderTarget(target); this.uniforms.waves.value = this.a.texture;
    }
    for (const d of this.drops) { const was = d.z; d.z += dt; if (was < 0 && d.z >= 0) { this.drop(d.x, d.y, 0.16, -0.05); this.heard?.(1); } }
    if ((this.alive -= dt) > 0) { let back = 0; for (let i = 0; i < SPRAY; i++) { const k = i * 3; if (this.at[k + 2] < -9) continue; this.go[k + 2] -= FALL * dt; for (let j = 0; j < 3; j++) this.at[k + j] += this.go[k + j] * dt; if (this.at[k + 2] < 0) { if (back++ < 6 && this.size[i] > 0.02) { this.drop(this.at[k], this.at[k + 1], 0.12, -this.size[i] * 0.5); this.heard?.(this.size[i] * 7); } this.at[k + 2] = -99; } } (this.spray.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; }
  }
  /** For tests: the lowest and highest the water is now, in meters, and where the lowest is. */
  range(renderer: THREE.WebGLRenderer) { const { width: w, height: h } = this.a, d = new Uint16Array(w * h * 4); renderer.readRenderTargetPixels(this.a, 0, 0, w, h, d); let lo = 0, hi = 0, at = 0; for (let i = 0; i < d.length; i += 4) { const v = THREE.DataUtils.fromHalfFloat(d[i]); if (v < lo) { lo = v; at = i / 4; } hi = Math.max(hi, v); } return [lo, hi, ((at % w) / w - 0.5) * 2 * this.rx, (Math.floor(at / w) / h - 0.5) * 2 * this.ry]; }
  dispose() { this.a.dispose(); this.b.dispose(); this.quad.dispose(); this.sim.dispose(); this.pool.dispose(); this.pool.geometry.dispose(); this.spray.geometry.dispose(); (this.spray.material as THREE.Material).dispose(); }
}

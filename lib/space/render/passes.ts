import { Pass } from "postprocessing";
import * as THREE from "three";

const FULL = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }";
const shader = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines: Record<string, number> = {}) =>
  new THREE.ShaderMaterial({ uniforms, defines, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
const target = (type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

/** Ground truth ambient occlusion (GTAO): how much open sky each point sees, found by walking the depth picture. Half size, then smoothed. */
export class GtaoPass extends Pass {
  private half = target(THREE.HalfFloatType); private soft = target(THREE.HalfFloatType);
  private u = { depth: { value: null as THREE.Texture | null }, proj: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, size: { value: new THREE.Vector2() }, turn: { value: 0 } };
  private find: THREE.ShaderMaterial; private smooth: THREE.ShaderMaterial; private apply: THREE.ShaderMaterial; private n = 0;

  constructor(private eye: THREE.PerspectiveCamera, slices: number, steps: number, strength: number) {
    super("Gtao"); this.needsDepthTexture = true;
    const view = "uniform sampler2D depth; uniform mat4 proj, inv; uniform vec2 size; varying vec2 vUv; vec3 at(vec2 uv) { vec4 p = inv * vec4(vec3(uv, texture2D(depth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }";
    this.find = shader(this.u, /* glsl */ `${view} uniform float turn;
      void main() {
        float d = texture2D(depth, vUv).r; if (d >= 1.) { gl_FragColor = vec4(1., 1e4, 0., 1.); return; }
        vec3 P = at(vUv), V = normalize(-P); vec2 px = 1. / size;
        vec3 l = P - at(vUv - vec2(px.x, 0.)), r = at(vUv + vec2(px.x, 0.)) - P, b = P - at(vUv - vec2(0., px.y)), t = at(vUv + vec2(0., px.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        // The reach grows with distance, so a rivet and a 400 m hull both get their creases.
        float reach = clamp(-P.z * .055, .35, 16.), span = reach * proj[1][1] * .5 / -P.z; span = min(span, .16); vec2 fit = vec2(size.y / size.x, 1.);
        vec2 g = floor(gl_FragCoord.xy); float n1 = fract(52.9829189 * fract(dot(g + turn * 5.588238, vec2(.06711056, .00583715)))), n2 = fract(.25 * mod(g.y - g.x, 4.) + turn * .618), open = 0.;
        for (int s = 0; s < SLICES; s++) {
          float phi = (float(s) + n1) * 3.14159265 / float(SLICES); vec3 dir = vec3(cos(phi), sin(phi), 0.), ortho = dir - dot(dir, V) * V, axis = normalize(cross(ortho, V)), pn = N - axis * dot(N, axis);
          float len = max(length(pn), 1e-4), cn = clamp(dot(pn, V) / len, -1., 1.), n = sign(dot(ortho, pn)) * acos(cn); vec2 h;
          for (int side = 0; side < 2; side++) {
            float sg = side == 0 ? 1. : -1., low = cos(n + sg * 1.5707963), best = low;
            for (int i = 0; i < STEPS; i++) { float k = (float(i) + n2 + .15) / float(STEPS); k *= k; vec2 uv = vUv + sg * dir.xy * fit * max(k * span, 1.6 * px.y * float(i + 1)); if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break; vec3 D = at(uv) - P; float far = length(D); best = max(best, mix(low, dot(D / max(far, 1e-5), V), clamp(1.6 - 1.6 * far / reach, 0., 1.))); }
            h[side] = sg * acos(clamp(best, -1., 1.));
          }
          vec2 a = vec2(n) + clamp(h - n, vec2(-1.5707963), vec2(1.5707963));
          open += len * (cn + 2. * a.x * sin(n) - cos(2. * a.x - n) + cn + 2. * a.y * sin(n) - cos(2. * a.y - n)) * .25;
        }
        gl_FragColor = vec4(clamp(open / float(SLICES), 0., 1.), -P.z, 0., 1.);
      }`, { SLICES: slices, STEPS: steps });
    this.smooth = shader({ map: { value: this.half.texture }, size: this.u.size }, /* glsl */ `uniform sampler2D map; uniform vec2 size; varying vec2 vUv;
      void main() { vec2 c = texture2D(map, vUv).rg; float sum = 0., w = 0.; for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 s = texture2D(map, vUv + (vec2(x, y) + .5) / size).rg; float k = exp(-abs(s.y - c.y) / (c.y * .012 + .02)) + 1e-4; sum += s.x * k; w += k; } gl_FragColor = vec4(sum / w, c.y, 0., 1.); }`);
    this.apply = shader({ map: { value: null }, ao: { value: this.soft.texture }, power: { value: strength } }, /* glsl */ `uniform sampler2D map, ao; uniform float power; varying vec2 vUv;
      void main() { vec4 c = texture2D(map, vUv); float a = pow(clamp(texture2D(ao, vUv).r, .0, 1.), power), glow = smoothstep(.9, 3., max(c.r, max(c.g, c.b))); gl_FragColor = vec4(c.rgb * mix(a, 1., glow), c.a); }`);
  }
  override setDepthTexture(t: THREE.Texture) { this.u.depth.value = t; }
  override setSize(w: number, h: number) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.half.setSize(x, y); this.soft.setSize(x, y); this.u.size.value.set(x, y); }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    this.u.proj.value.copy(this.eye.projectionMatrix); this.u.inv.value.copy(this.eye.projectionMatrixInverse); this.u.turn.value = this.n = (this.n + 1) % 8;
    for (const [m, to] of [[this.find, this.half], [this.smooth, this.soft]] as const) { this.fullscreenMaterial = m; r.setRenderTarget(to); r.render(this.scene, this.camera); }
    this.apply.uniforms.map.value = input.texture; this.fullscreenMaterial = this.apply; r.setRenderTarget(this.renderToScreen ? null : output); r.render(this.scene, this.camera);
  }
  override dispose() { super.dispose(); for (const x of [this.half, this.soft, this.find, this.smooth, this.apply]) x.dispose(); }
}

const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/**
 * Temporal antialiasing: every frame is drawn a fraction of a pixel off, then merged with the frames before it, moved to where they belong now.
 * This is what keeps thin metal detail from shimmering. `carry` is the flyer: it moves with the camera, so its pixels are moved by its own motion.
 */
export class TaaPass extends Pass {
  private past = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)]; private n = 0; private fresh = true; private w = 1; private h = 1;
  private now = new THREE.Matrix4(); private before = new THREE.Matrix4(); private was = new THREE.Matrix4(); private blend: THREE.ShaderMaterial; private copy: THREE.ShaderMaterial;
  private u = { map: { value: null as THREE.Texture | null }, past: { value: null as THREE.Texture | null }, depth: { value: null as THREE.Texture | null }, size: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, last: { value: new THREE.Matrix4() }, move: { value: new THREE.Matrix4() }, body: { value: new THREE.Vector4(0, 0, 0, 0) }, keep: { value: 0 }, jitter: { value: new THREE.Vector2() } };

  constructor(private eye: THREE.PerspectiveCamera, private carry: THREE.Object3D, private radius: number) {
    super("Taa"); this.needsDepthTexture = true;
    this.blend = shader(this.u, /* glsl */ `uniform sampler2D map, past, depth; uniform vec2 size, jitter; uniform mat4 inv, last, move; uniform vec4 body; uniform float keep; varying vec2 vUv;
      vec3 squash(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); } vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3); }
      vec3 ycc(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); } vec3 rgb(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
      vec3 sharp(vec2 uv) { vec2 p = uv * size, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, a = (c - 1.) / size, b = (c + w2 / w12) / size, d = (c + 2.) / size;
        vec4 s = vec4(texture2D(past, vec2(b.x, a.y)).rgb, 1.) * w12.x * w0.y + vec4(texture2D(past, vec2(a.x, b.y)).rgb, 1.) * w0.x * w12.y + vec4(texture2D(past, b).rgb, 1.) * w12.x * w12.y + vec4(texture2D(past, vec2(d.x, b.y)).rgb, 1.) * w3.x * w12.y + vec4(texture2D(past, vec2(b.x, d.y)).rgb, 1.) * w12.x * w3.y; return max(s.rgb / s.a, 0.); }
      void main() {
        vec2 px = 1. / size, best = vUv; float z = 1.; vec3 m1 = vec3(0.), m2 = vec3(0.), c = vec3(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 uv = vUv + vec2(x, y) * px; vec3 raw = texture2D(map, uv).rgb; if (!(raw.r + raw.g + raw.b < 1e6)) raw = vec3(0.); vec3 s = ycc(squash(max(raw, 0.))); m1 += s; m2 += s * s; if (x == 0 && y == 0) c = s; float d = texture2D(depth, uv).r; if (d < z) { z = d; best = uv; } }
        m1 /= 9.; vec3 dev = sqrt(max(m2 / 9. - m1 * m1, 0.)) * 1.25;
        vec4 p = inv * vec4(vec3(best, z) * 2. - 1., 1.); p /= p.w; if (distance(p.xyz, body.xyz) < body.w) p = move * p;
        vec4 q = last * p; vec2 from = q.xy / q.w * .5 + .5 + (vUv - best); float k = keep; if (from.x < 0. || from.x > 1. || from.y < 0. || from.y > 1. || q.w <= 0.) k = 0.;
        vec3 old = clamp(ycc(squash(sharp(from))), m1 - dev, m1 + dev); float fast = length((from - vUv) * size); k *= mix(1., .86, clamp(fast / 40., 0., 1.));
        gl_FragColor = vec4(open(clamp(rgb(mix(c, old, k)), 0., .999)), 1.);
      }`);
    this.copy = shader({ map: { value: null } }, "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }");
  }
  /** Call once a frame after the camera is in place and before drawing: it nudges the picture by part of a pixel. */
  begin() {
    const c = this.eye; c.updateMatrixWorld(); c.updateProjectionMatrix(); this.now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const i = (this.n % 8) + 1;
    c.projectionMatrix.elements[8] += ((halton(i, 2) - 0.5) * 2) / this.w; c.projectionMatrix.elements[9] += ((halton(i, 3) - 0.5) * 2) / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  /** Forget the past frames, after a cut or a jump. */
  cut() { this.fresh = true; }
  override setDepthTexture(t: THREE.Texture) { this.u.depth.value = t; }
  override setSize(w: number, h: number) { this.w = w; this.h = h; this.u.size.value.set(w, h); for (const p of this.past) p.setSize(w, h); this.fresh = true; }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    const u = this.u, a = this.past[this.n % 2], b = this.past[(this.n + 1) % 2], m = this.carry.matrixWorld; if (this.fresh) { this.before.copy(this.now); this.was.copy(m); }
    u.map.value = input.texture; u.past.value = a.texture; u.inv.value.copy(this.now).invert(); u.last.value.copy(this.before); u.move.value.copy(m).invert().premultiply(this.was); u.body.value.set(m.elements[12], m.elements[13], m.elements[14], this.radius); u.keep.value = this.fresh ? 0 : 0.92;
    this.fullscreenMaterial = this.blend; r.setRenderTarget(b); r.render(this.scene, this.camera);
    this.copy.uniforms.map.value = b.texture; this.fullscreenMaterial = this.copy; r.setRenderTarget(this.renderToScreen ? null : output); r.render(this.scene, this.camera);
    this.before.copy(this.now); this.was.copy(m); this.fresh = false; this.n++;
  }
  override dispose() { super.dispose(); for (const x of [...this.past, this.blend, this.copy]) x.dispose(); }
}

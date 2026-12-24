import * as THREE from "three";
import { NOISE } from "./glsl";

/** The light that runs through a place when it wakes: it starts at `from` and has come `reach` meters. Below 0 the place sleeps. */
export type Wake = { from: { value: THREE.Vector3 }; reach: { value: number } };
export const makeWake = (): Wake => ({ from: { value: new THREE.Vector3() }, reach: { value: -1 } });
const GOLD = new THREE.Color("#ffb040"), ICE = new THREE.Color("#8fbcff");
const TEXTURED = ["hull", "mech", "trim", "stone", "rock", "floor", "bark", "leaf"] as const; type SetName = (typeof TEXTURED)[number];
type Set4 = { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; glow?: THREE.Texture };

const dot = (r: number, g: number, b: number, color = false) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
/** Stand-ins until a set has loaded: the shader reads these maps, so a material without them would not compile and its part would vanish. */
const PLAIN = { color: dot(96, 100, 108, true), normal: dot(128, 128, 255), orm: dot(255, 200, 0), glow: dot(0, 0, 0) };

/** Every solid surface in the world is one of a few shared tiling materials, so detail stays sharp at arm's length however large the thing is. */
export class Materials {
  readonly time = { value: 0 }; readonly wash = { value: new THREE.Vector4(0, -1e4, 0, 0) }; private detail = { value: null as THREE.Texture | null }; private sets = new Map<SetName, Set4>(); private made = new Map<string, THREE.Material>(); private images: THREE.TextureLoader; private parallax: boolean;
  constructor(private manager: THREE.LoadingManager, private anisotropy: number, high: boolean) { this.images = new THREE.TextureLoader(manager); this.parallax = high; }

  async image(file: string, color: boolean) { const t = await this.images.loadAsync(`/space/tex/${file}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = true; t.anisotropy = this.anisotropy; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }
  async load(name: SetName, size: "1k" | "2k" = "1k") {
    const [color, normal, orm, glow] = await Promise.all([this.image(`${name}-color-${size}`, true), this.image(`${name}-normal-${size}`, false), this.image(`${name}-orm-${size}`, false), name === "trim" ? this.image(`${name}-glow-${size}`, false) : undefined]);
    const old = this.sets.get(name); this.sets.set(name, { color, normal, orm, glow });
    for (const [key, m] of this.made) if (m instanceof THREE.MeshStandardMaterial && this.source(key.split("/")[1]) === name) this.dress(m, name); if (old) for (const t of Object.values(old)) t?.dispose();
  }
  async loadDetail() { this.detail.value = await this.image("detail-normal-1k", false); }
  private source(slot: string) { return slot === "hullblack" ? "hull" : slot === "litter" ? "leaf" : slot; }
  private dress(m: THREE.MeshStandardMaterial, set: SetName) { const s = this.sets.get(set) ?? { ...PLAIN, glow: set === "trim" ? PLAIN.glow : undefined }; if (m.name !== "hullblack") m.map = s.color; m.normalMap = s.normal; m.aoMap = m.roughnessMap = m.metalnessMap = s.orm; if (s.glow) m.emissiveMap = s.glow; }

  /** The material for a slot at one place. Places have their own wake and, if given, their own reflections. */
  get(place: string, slot: string, wake: Wake, env?: THREE.Texture | null): THREE.Material {
    const key = `${place}/${slot}`, had = this.made.get(key); if (had) return had; const m = this.make(slot, wake); m.name = slot; if (env && m instanceof THREE.MeshStandardMaterial) m.envMap = env; this.made.set(key, m); return m;
  }
  /** Gives a place its own reflections, once they have been captured. */
  reflect(place: string, env: THREE.Texture, strength: number) { for (const [k, m] of this.made) if (k.startsWith(place + "/") && m instanceof THREE.MeshStandardMaterial) { m.envMap = env; m.envMapIntensity = strength; } }

  private make(slot: string, wake: Wake): THREE.Material {
    if (slot === "void") return new THREE.MeshBasicMaterial({ color: 0x000000 });
    if (slot === "lampgold" || slot === "lampice") return this.lamp(slot === "lampgold", wake);
    if (slot === "glass") return new THREE.MeshPhysicalMaterial({ color: 0x9db4c8, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
    const set = this.source(slot) as SetName, tex = (TEXTURED as readonly string[]).includes(set), black = slot === "hullblack";
    const base = { vertexColors: true, roughness: 1, metalness: 1 } as const; let m: THREE.MeshStandardMaterial;
    if (black) m = new THREE.MeshPhysicalMaterial({ ...base, color: 0x0b0d12, clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.62, metalness: 0.4 });
    else if (slot === "foil") m = new THREE.MeshStandardMaterial({ ...base, color: 0xffb45a, roughness: 0.3 });
    else if (slot === "solar") m = new THREE.MeshPhysicalMaterial({ ...base, color: 0x0a1330, roughness: 0.24, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
    else if (slot === "leaf" || slot === "litter") m = new THREE.MeshStandardMaterial({ ...base, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    else m = new THREE.MeshStandardMaterial(base);
    m.name = slot; if (tex) this.dress(m, set); if (slot === "trim") { m.emissive.copy(GOLD); m.emissiveIntensity = 5.5; }
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { wakeFrom: wake.from, wakeReach: wake.reach, time: this.time, wash: this.wash, detailMap: this.detail }); const alive = slot === "leaf" || slot === "bark", deep = this.parallax && (slot === "hull" || slot === "mech" || slot === "stone");
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt; uniform float time; uniform vec4 wash;").replace("#include <project_vertex>", /* glsl */ `
        vec4 spot = vec4(transformed, 1.);
        #ifdef USE_BATCHING
          spot = batchingMatrix * spot; ${slot === "rock" ? "vMapUv *= length(batchingMatrix[0].xyz) * .1; vNormalMapUv *= length(batchingMatrix[0].xyz) * .1; vRoughnessMapUv *= length(batchingMatrix[0].xyz) * .1; vMetalnessMapUv *= length(batchingMatrix[0].xyz) * .1; vAoMapUv *= length(batchingMatrix[0].xyz) * .1;" : ""} // laid out for a rock 10 m in radius
        #endif
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        spot = modelMatrix * spot;
        ${alive ? /* glsl */ `{ float sway = ${slot === "leaf" ? "1." : "color.b"}, gust = wash.w * exp(-distance(spot.xyz, wash.xyz) * .16), ph = color.b * 6.28 + spot.x * .7 + spot.z * .5;
          spot.xyz += sway * (vec3(sin(time * .9 + ph), sin(time * 1.3 + ph * 1.7) * .5, cos(time * .8 + ph)) * .028 + normalize(spot.xyz - wash.xyz + 1e-4) * gust * .34 + vec3(sin(time * 17. + ph * 3.), cos(time * 21. + ph * 5.), sin(time * 19. + ph)) * gust * .10); }` : ""}
        vAt = spot.xyz; vec4 mvPosition = viewMatrix * spot; gl_Position = projectionMatrix * mvPosition;`);
      const uv = (chunk: string) => { let c = THREE.ShaderChunk[chunk as keyof typeof THREE.ShaderChunk]; for (const n of ["vMapUv", "vNormalMapUv", "vRoughnessMapUv", "vMetalnessMapUv", "vAoMapUv", "vEmissiveMapUv"]) c = c.replaceAll(n, "pUv"); return c; };
      let f = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vAt; uniform vec3 wakeFrom; uniform float wakeReach, time; uniform sampler2D detailMap; ${NOISE}`);
      if (tex) f = f.replace("void main() {", /* glsl */ `void main() {
        vec2 pUv = vNormalMapUv; float away = length(vViewPosition); ${slot === "leaf" ? "if (away < 2.2) discard; // a leaf against the lens would fill the picture" : ""}
        ${deep ? /* glsl */ `if (away < 14.) { // relief: walk the view ray into the height map
          vec3 dx = dFdx(vAt), dy = dFdy(vAt), n0 = normalize(cross(dx, dy)); vec2 ux = dFdx(pUv), uy = dFdy(pUv); float det = ux.x * uy.y - ux.y * uy.x;
          if (abs(det) > 1e-12) { vec3 T = (dx * uy.y - dy * ux.y) / det, B = (dy * ux.x - dx * uy.x) / det, e = normalize(cameraPosition - vAt); float up = max(abs(dot(n0, e)), .22); float depth = .05 * smoothstep(14., 8., away);
            vec2 slide = -vec2(dot(e, T) / dot(T, T), dot(e, B) / dot(B, B)) * depth / up; float layer = 0., step_ = 1. / 10., was = 1., now = 1.; vec2 q = pUv;
            for (int i = 0; i < 10; i++) { now = 1. - textureGrad(normalMap, q, ux, uy).b; if (layer >= now) break; was = now; layer += step_; q = pUv + slide * layer; }
            float after = now - layer, before = was - layer + step_; pUv = q - slide * step_ * clamp(after / min(after - before, -1e-4), 0., 1.); } }` : ""}`)
        .replace("#include <map_fragment>", uv("map_fragment")).replace("#include <roughnessmap_fragment>", uv("roughnessmap_fragment")).replace("#include <metalnessmap_fragment>", uv("metalnessmap_fragment")).replace("#include <emissivemap_fragment>", uv("emissivemap_fragment")).replace("#include <aomap_fragment>", uv("aomap_fragment"))
        .replace("#include <normal_fragment_maps>", /* glsl */ `{ vec3 k; k.xy = texture2D(normalMap, pUv).rg * 2. - 1.; float close = smoothstep(16., 5., away); if (close > 0.) k.xy += (texture2D(detailMap, pUv * ${slot === "bark" ? "2." : "11."}).rg * 2. - 1.) * close * .55; k.z = sqrt(clamp(1. - dot(k.xy, k.xy), .02, 1.)); normal = normalize(tbn * k); }`);
      f = f.replace("#include <color_fragment>", /* glsl */ `
          float macro = vnoise(vAt * .027) * .6 + vnoise(vAt * .11 + 7.) * .4; diffuseColor.rgb *= (.90 + .16 * vColor.b) * mix(.78, 1.12, macro);
          vec3 tilt = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * vAt; float chips = vnoise(tilt * 1.7) * .45 + vnoise(tilt * 6.1 + 3.) * .33 + vnoise(tilt * 21. + 9.) * .22; // three sizes on a tilted grid: one size, or a straight grid, reads as camouflage
          float bare = ${alive || slot === "rock" ? "0." : "smoothstep(.66, .92, vColor.g * .55 + chips * 1.1 - .55)"}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .38, .43), bare * ${black || slot === "stone" ? ".25" : ".7"});`)
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, bare * .8); roughnessFactor = clamp(roughnessFactor + (macro - .5) * .18, .05, 1.);");
      if (tex) f = f.replace(uv("metalnessmap_fragment"), uv("metalnessmap_fragment") + "\nmetalnessFactor = max(metalnessFactor, bare * .8); roughnessFactor = clamp(roughnessFactor + (macro - .5) * .18, .05, 1.);");
      f = f.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vColor.r; reflectedLight.indirectSpecular *= mix(vColor.r, 1., .25); reflectedLight.directDiffuse *= mix(.55, 1., vColor.r);");
      if (slot === "trim") f = f.replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\ntotalEmissiveRadiance *= awake(vAt, vColor.b);`).replace("void main() {", `${AWAKE}\nvoid main() {`);
      if (slot === "leaf") f = f.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * .22; // light passing through the leaf");
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => `${slot}/${this.parallax}`; return m;
  }
  private lamp(gold: boolean, wake: Wake) {
    return new THREE.ShaderMaterial({ uniforms: { wakeFrom: wake.from, wakeReach: wake.reach, time: this.time, tint: { value: gold ? GOLD : ICE }, asleep: { value: gold ? 0 : 0.35 } }, vertexColors: true,
      vertexShader: /* glsl */ `varying vec3 vAt; varying float seed; void main() { vec4 p = vec4(position, 1.);
        #ifdef USE_BATCHING
          p = getBatchingMatrix(getIndirectIndex(gl_DrawID)) * p;
        #endif
        p = modelMatrix * p; vAt = p.xyz; seed = color.b; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: /* glsl */ `varying vec3 vAt; varying float seed; uniform vec3 wakeFrom, tint; uniform float wakeReach, time, asleep; ${AWAKE} void main() { float on = awake(vAt, seed); gl_FragColor = vec4(tint * mix(asleep * (.6 + .4 * sin(time * 1.4 + seed * 20.)), 7., on) + .004, 1.); }` });
  }
}
const AWAKE = /* glsl */ `float awake(vec3 p, float seed) { float past = wakeReach - distance(p, wakeFrom) - seed * 9.; if (past < 0.) return 0.; float flick = past < 14. ? step(.4, fract(time * 9. + seed * 17.)) : 1.; return flick * smoothstep(0., 3., past) * (.55 + .45 * seed); }`;

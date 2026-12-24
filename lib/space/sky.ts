import * as THREE from "three";
import { NOISE, STARS } from "./glsl";

const PASS = /* glsl */ `varying vec3 vDir; void main() { vDir = (modelMatrix * vec4(position, 0.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

/** Faint clouds of dust, painted once into a cube so they cost nothing per frame. */
export class Nebula {
  readonly target = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
  private scene = new THREE.Scene();
  private camera = new THREE.CubeCamera(0.1, 10, this.target);
  private material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { seed: { value: 0 }, warm: { value: 0 } }, vertexShader: PASS,
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform float seed, warm; ${NOISE}
    void main() {
      vec3 d = normalize(vDir), p = d * 1.7 + seed * 11.3;
      float w = fbm(p + 1.4 * fbm(p * 1.6)), veil = smoothstep(.40, .86, w), dark = smoothstep(.42, .7, fbm(p * 2.3 + 8.));
      vec3 deep = mix(vec3(.0002, .0005, .0030), vec3(.004, .0012, .006), warm);
      vec3 glow = mix(vec3(.0008, .0044, .030), vec3(.034, .006, .015), warm), core = mix(vec3(.012, .030, .11), vec3(.12, .035, .02), warm);
      vec3 c = deep + glow * veil * (1. - .75 * dark) + core * pow(veil, 4.) * .5 * (1. - dark);
      gl_FragColor = vec4(c, 1.);
    }`,
  });
  constructor() { this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), this.material)); }
  paint(renderer: THREE.WebGLRenderer, seed: number, warm: number) {
    this.material.uniforms.seed.value = seed; this.material.uniforms.warm.value = warm; this.camera.update(renderer, this.scene);
  }
}

export function makeSky(nebula: THREE.CubeTexture) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { nebula: { value: nebula } }, vertexShader: PASS,
    fragmentShader: /* glsl */ `varying vec3 vDir; uniform samplerCube nebula; ${NOISE}${STARS}
    void main() { vec3 d = normalize(vDir); gl_FragColor = vec4(textureCube(nebula, vec3(-d.x, d.yz)).rgb + stars(d), 1.); }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

/** A dark world under everything, only its edge catching the light. */
export function makePlanet(radius: number, sun: THREE.Vector3) {
  const group = new THREE.Group(), uniforms = { sun: { value: sun.clone().normalize() }, time: { value: 0 } };
  const vertexShader = /* glsl */ `varying vec3 vN, vW, vO; void main() { vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const ground = new THREE.Mesh(new THREE.SphereGeometry(radius, 192, 128), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: /* glsl */ `varying vec3 vN, vW, vO; uniform vec3 sun; uniform float time; ${NOISE}
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float day = smoothstep(-.12, .55, dot(n, sun)), edge = pow(clamp(1. - dot(n, v), 0., 1.), 26.);
      vec3 p = vO * 7.; float land = fbm(p + fbm(p * 2.) * .6), cloud = smoothstep(.50, .78, fbm(vO * vec3(9., 22., 9.) + fbm(vO * 14.) * 1.5 + time * .004));
      vec3 c = mix(vec3(.002, .010, .040), vec3(.012, .022, .045), smoothstep(.46, .6, land)); c = mix(c, vec3(.16, .24, .42), cloud * .75);
      float h = max(dot(n, normalize(sun + v)), 0.); c += vec3(.5, .7, 1.) * pow(h, 90.) * .12 * (1. - cloud) * step(land, .5);
      gl_FragColor = vec4(c * day * .35 + vec3(.05, .28, 1.) * edge * (.03 + 1.5 * smoothstep(-.35, .5, dot(n, sun))), 1.);
    }` }));
  const air = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.016, 192, 128), new THREE.ShaderMaterial({ uniforms, vertexShader, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fragmentShader: /* glsl */ `varying vec3 vN, vW; uniform vec3 sun;
    void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float k = pow(clamp(-dot(n, v) * 5.7, 0., 1.), 3.6); gl_FragColor = vec4(vec3(.05, .27, 1.) * k * (.03 + .9 * smoothstep(-.35, .5, dot(n, sun))), 1.); }` }));
  group.add(ground, air);
  return { group, uniforms };
}

/** Specks close to the camera. They give every move a sense of depth. */
export function makeDust(count: number) {
  const at = new Float32Array(count * 3), size = new Float32Array(count);
  for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) at[i * 3 + k] = (Math.random() - 0.5) * 60; size[i] = 0.4 + Math.random() ** 3 * 1.6; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const uniforms = { time: { value: 0 }, scale: { value: 1 } };
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute float size; uniform float time, scale; varying float a; void main() {
      vec3 p = position + vec3(sin(time * .05 + position.y), cos(time * .04 + position.x), sin(time * .03 + position.z)) * .8; p = mod(p - cameraPosition + 30., 60.) - 30. + cameraPosition;
      vec4 v = viewMatrix * vec4(p, 1.); a = smoothstep(1.5, 5., -v.z) * smoothstep(30., 14., -v.z) * .5; gl_PointSize = max(size * scale * 22. / -v.z, 1.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.45, .62, 1.) * a * pow(max(1. - d, 0.), 2.), 1.); }` }));
  dust.frustumCulled = false;
  return { dust, uniforms };
}

import * as THREE from "three";
import { NOISE } from "./glsl";
import { HOLE } from "./map";

/** Specks carried by a flow, moved wholly by the graphics chip. `gate` turns inward over the film; `hole` is matter spiraling into the black hole. Both live in their place's own space. */
export function makeDrift(kind: "gate" | "hole", count: number) {
  const g = new THREE.BufferGeometry(), at = new Float32Array(count * 3), seed = new Float32Array(count * 2); let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) { at.set([r(), r() * Math.PI * 2, r() - 0.5], i * 3); seed.set([r(), r()], i * 2); } g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 2));
  const uniforms = { time: { value: 0 }, scale: { value: 1 }, gold: { value: 0 } };
  // position.x is where on its way a speck starts, y its angle, z how far it lies off the plane.
  const path = kind === "gate" ? /* glsl */ `float age = fract(time * (.018 + .02 * seed.x) + position.x), r = mix(79., 14., pow(age, 1.4)), a = position.y + 5. / (r * .05 + 1.) + time * .02; vec3 p = vec3(cos(a) * r, sin(a) * r, position.z * 3.);
      vec3 q = p * .09 + vec3(0., 0., time * .07); p += (vec3(vnoise(q), vnoise(q + 17.), vnoise(q + 43.)) - .5) * vec3(9., 9., 5.); float size = .05 + .13 * seed.y * seed.y; glow = sin(3.1416 * age) * (.35 + .65 * smoothstep(20., 78., r)); hue = gold;`
    : /* glsl */ `float age = fract(time * (.008 + .008 * seed.x) + position.x), k = mix(26., 4.2, pow(age, .75)), r = k * ${HOLE.radius.toFixed(1)}, a = position.y * .22 + 30. / k + floor(seed.y * 2.) * 3.1416; vec3 p = vec3(cos(a) * r, position.z * r * .06, sin(a) * r);
      vec3 q = p * .012; p += (vec3(vnoise(q), vnoise(q + 17.), vnoise(q + 43.)) - .5) * r * .12; float size = .25 + 1.1 * seed.x * seed.x; glow = smoothstep(0., .15, age) * smoothstep(1., .9, age) * mix(.25, 1., age); hue = 1.;`;
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec2 seed; uniform float time, scale, gold; varying float glow, hue; ${NOISE} void main() { ${path} vec4 v = modelViewMatrix * vec4(p, 1.); float px = scale * size / max(-v.z, .1); glow *= min(px / 1.4, 1.) * smoothstep(1.5, 6., -v.z) * min(1., 4. / px); gl_PointSize = clamp(px, 1.4, 5.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `varying float glow, hue; void main() { float k = clamp(1. - length(gl_PointCoord - .5) * 2., 0., 1.); gl_FragColor = vec4(mix(vec3(.30, .62, 1.5), vec3(1.7, .72, .20), hue) * glow * k * 1.5, 1.); }` }));
  points.frustumCulled = false; points.renderOrder = 7; return { points, uniforms };
}

/** Leaves on their way to the pool. A drop with a negative age is a leaf still falling: it lands, and starts its ring, at zero. */
export function makeLeaves(drops: THREE.Vector3[], waves: THREE.IUniform, rx: number, ry: number) {
  const g = new THREE.PlaneGeometry(0.34, 0.34); const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { drops: { value: drops }, waves },
    vertexShader: /* glsl */ `uniform sampler2D waves; uniform vec3 drops[${drops.length}]; varying vec2 u; varying float lit; void main() { vec3 d = drops[gl_InstanceID]; float age = d.z, up = max(-age, 0.), id = float(gl_InstanceID); u = uv - .5; float gone = step(9., age), t = up * 1.7 + id * 2.;
      vec3 p = position * (1. - gone) * smoothstep(9., 7.5, age); float a = up > 0. ? sin(t) * .9 : 0., b = up > 0. ? t * .6 : id; p = vec3(p.x * cos(b) - p.y * sin(b), p.x * sin(b) + p.y * cos(b), p.z); p = vec3(p.x, p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a));
      vec3 at = vec3(d.xy + vec2(sin(t), cos(t * .8)) * min(up, 1.) * .45, up * 1.15 + .03); vec2 box = vec2(${rx.toFixed(1)}, ${ry.toFixed(1)}) * 2.; vec3 lift = vec3(texture2D(waves, d.xy / box + .5).r, texture2D(waves, (d.xy + vec2(.2, 0.)) / box + .5).r, texture2D(waves, (d.xy + vec2(0., .2)) / box + .5).r); if (up <= 0.) { at.z += lift.x; p.z += dot(p.xy, lift.yz - lift.x) * 5.; } /* it rides the waves */ lit = .55 + .45 * cos(a); gl_Position = projectionMatrix * modelViewMatrix * vec4(p + at, 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 u; varying float lit; void main() { float w = .30 * sqrt(clamp(1. - pow(abs(u.y) * 2., 2.), 0., 1.)) * (1. + .10 * sin(u.y * 34.)); if (abs(u.x) > w) discard; gl_FragColor = vec4(mix(vec3(.30, .15, .025), vec3(.52, .30, .06), smoothstep(.0, .05, abs(u.x))) * lit, 1.); }` }), drops.length);
  const m = new THREE.Matrix4(); drops.forEach((_, i) => mesh.setMatrixAt(i, m)); mesh.frustumCulled = false; return mesh;
}

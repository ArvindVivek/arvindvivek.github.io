import * as THREE from "three";
import { NOISE, STARS } from "./glsl";

/** A black hole drawn by following each ray of light as it bends. The disk is seen over and under it, as in real life. */
export function makeHole(nebula: THREE.CubeTexture, steps: number) {
  const uniforms = { nebula: { value: nebula }, time: { value: 0 }, center: { value: new THREE.Vector3() }, unit: { value: 1 }, turn: { value: new THREE.Matrix3() }, pull: { value: 0 }, lit: { value: 0 } };
  // The flat sheet it is drawn on always faces the camera. 1 unit = the hole's own radius.
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, defines: { STEPS: steps },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vP; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec3 vW; varying vec2 vP; uniform samplerCube nebula; uniform float time, unit, pull, lit; uniform vec3 center; uniform mat3 turn; ${NOISE}${STARS}
    vec4 disk(vec3 p, vec3 dir) {
      float r = length(p.xz); if (r < 2.6 || r > 11.) return vec4(0.);
      float a = atan(p.z, p.x), spin = time * 2.6 / pow(r, 1.5);
      vec2 q = vec2(cos(a + spin), sin(a + spin)) * r;
      float band = fbm(vec3(r * 3.4, q * .16 + 3.)), wisp = fbm(vec3(q * .9, r * .5 + 9.));
      float fade = smoothstep(2.6, 3.3, r) * pow(smoothstep(11., 3., r), 1.8), d = fade * (.20 + 1.5 * band * band + 1.4 * smoothstep(.45, .8, wisp) * band);
      vec3 way = normalize(cross(p, vec3(0., 1., 0.))); float beam = pow(1. + .52 * dot(way, -dir) , 3.2);
      vec3 c = mix(vec3(1., .20, .025), vec3(1., .72, .30), smoothstep(8., 2.8, r) * .9);
      return vec4(c * d * beam * (.92 + 2.2 * pull + .45 * lit), clamp(d * 1.5, 0., .94));
    }
    void main() {
      vec3 ro = turn * ((cameraPosition - center) / unit), rd = turn * normalize(vW - cameraPosition), p = ro, v = rd; float b = length(vP);
      float skip = max(length(ro) - 20., 0.); p += v * skip; vec3 col = vec3(0.); float a = 1., near = 1e3; vec3 L = cross(p, v); float h2 = dot(L, L); bool gone = false; int hits = 0;
      for (int i = 0; i < STEPS; i++) {
        float r2 = dot(p, p), r = sqrt(r2); near = min(near, r); if (r < 1.) { gone = true; break; } if (r > 21. && dot(p, v) > 0.) break;
        float dt = clamp(r * .10, .035, .8); vec3 o = p; v += -1.5 * h2 * p / (r2 * r2 * r) * dt; p += v * dt;
        if (o.y * p.y < 0. && hits < 2) { hits++; vec3 hit = mix(o, p, o.y / (o.y - p.y)); vec4 k = disk(hit, normalize(v)); col += a * k.rgb; a *= 1. - k.a; if (a < .02) break; }
      }
      vec3 d = normalize(v * turn); // back to the sky's own directions
      if (!gone) { a *= smoothstep(1.52, 1.75, near); col += a * (textureCube(nebula, vec3(-d.x, d.yz)).rgb + stars(d)); /* light that grazed the hole is scrambled into dots, so it fades out */ }
      gl_FragColor = vec4(col, smoothstep(17.5, 11., b));
    }`,
  }));
  mesh.renderOrder = -5;
  return { mesh, uniforms };
}

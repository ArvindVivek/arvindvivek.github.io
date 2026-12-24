import * as THREE from "three";
import { SUN } from "./map";

/** A cube picture of a studio in space. `gold` is the one the visors mirror: a warm sky sinking into black. */
export function makeEnv(renderer: THREE.WebGLRenderer, gold: boolean) {
  const scene = new THREE.Scene(), target = new THREE.WebGLCubeRenderTarget(gold ? 1024 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { gold: { value: gold ? 1 : 0 }, sun: { value: SUN } },
    vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */ `varying vec3 d; uniform float gold; uniform vec3 sun;
    float lamp(vec3 n, vec3 at, float size, float soft) { return smoothstep(cos(size + soft), cos(size), dot(n, normalize(at))); }
    void main() { vec3 n = normalize(d); float y = n.y * .5 + .5; vec3 c;
      if (gold > .5) {
        c = mix(vec3(.004, .004, .012), vec3(.030, .010, .010), smoothstep(.12, .36, y)); c = mix(c, vec3(.36, .26, .20), smoothstep(.36, .52, y)); c = mix(c, vec3(1.02, .96, .86), smoothstep(.50, .70, y)); c *= .55 + .45 * smoothstep(-1., .7, n.z + n.x * .3);
        c += vec3(9., 8.6, 7.8) * lamp(n, vec3(3.6, 4.2, 3.4), .13, .02) + vec3(0., .02, 1.5) * lamp(n, vec3(-4., .6, -2.2), .35, .5);
      } else {
        c = mix(vec3(.003, .007, .020), vec3(.012, .022, .055), smoothstep(.2, 1., y));
        c += vec3(9., 8.3, 7.2) * lamp(n, sun, .20, .10) + vec3(.9, .85, .8) * lamp(n, sun, .75, .5) + vec3(.10, .28, .85) * lamp(n, vec3(-.17, -.10, -.98), .34, .16) + vec3(.02, .05, .13) * lamp(n, vec3(.4, -1., .3), .9, .7);
      }
      gl_FragColor = vec4(c, 1.); }` })));
  new THREE.CubeCamera(0.1, 100, target).update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer), out = pmrem.fromCubemap(target.texture).texture; pmrem.dispose(); target.dispose();
  return out;
}

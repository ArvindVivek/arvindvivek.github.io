import * as THREE from "three";

/** A cube picture of a studio in space. `gold` is the one the visors mirror: a warm sky sinking into black. */
export function makeEnv(renderer: THREE.WebGLRenderer, gold: boolean) {
  const scene = new THREE.Scene(), target = new THREE.WebGLCubeRenderTarget(gold ? 1024 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { gold: { value: gold ? 1 : 0 } },
    vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */ `varying vec3 d; uniform float gold;
    float lamp(vec3 n, vec3 at, float size, float soft) { return smoothstep(cos(size + soft), cos(size), dot(n, normalize(at))); }
    void main() { vec3 n = normalize(d); float y = n.y * .5 + .5; vec3 c;
      if (gold > .5) {
        c = mix(vec3(.004, .004, .012), vec3(.030, .010, .010), smoothstep(.12, .36, y)); c = mix(c, vec3(.36, .26, .20), smoothstep(.36, .52, y)); c = mix(c, vec3(1.02, .96, .86), smoothstep(.50, .70, y)); c *= .55 + .45 * smoothstep(-1., .7, n.z + n.x * .3);
        c += vec3(9., 8.6, 7.8) * lamp(n, vec3(3.6, 4.2, 3.4), .13, .02) + vec3(0., .02, 1.5) * lamp(n, vec3(-4., .6, -2.2), .35, .5);
      } else {
        c = mix(vec3(.004, .008, .03), vec3(.02, .045, .15), smoothstep(.2, 1., y));
        c += vec3(7., 6.6, 6.) * lamp(n, vec3(3.6, 4.2, 3.4), .34, .12) + vec3(.35, 1.1, 4.2) * lamp(n, vec3(-4., 1.4, -2.6), .5, .3) + vec3(.2, .6, 2.6) * lamp(n, vec3(4., -.6, -3.2), .35, .3);
      }
      gl_FragColor = vec4(c, 1.); }` })));
  new THREE.CubeCamera(0.1, 100, target).update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer), out = pmrem.fromCubemap(target.texture).texture; pmrem.dispose(); target.dispose();
  return out;
}

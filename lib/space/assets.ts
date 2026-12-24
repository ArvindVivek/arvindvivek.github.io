import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export type Power = { value: number };
type Look = { clearcoat?: number; sheen?: number; glow?: number; env?: number };

/** Loads the baked objects and gives them their materials. `tick` hears how much has arrived, from 0 to 1. */
export async function loadAssets(maxAnisotropy: number, visorEnv: THREE.Texture, tick: (done: number) => void) {
  const manager = new THREE.LoadingManager(); manager.onProgress = (_, n, total) => tick(n / Math.max(total, 19));
  const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), images = new THREE.TextureLoader(manager);
  const map = (file: string, color: boolean) => images.loadAsync(`/space/${file}.webp`).then((t) => { t.flipY = false; t.anisotropy = maxAnisotropy; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; });
  const load = async (name: string) => {
    const [g, color, orm, normal, glow] = await Promise.all([gltf.loadAsync(`/space/${name}.glb`), map(`${name}-color`, true), map(`${name}-orm`, false), map(`${name}-normal`, false), map(`${name}-glow`, true)]);
    const material = (look: Look = {}) => new THREE.MeshPhysicalMaterial({
      map: color, aoMap: orm, roughnessMap: orm, metalnessMap: orm, normalMap: normal, emissiveMap: glow, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: look.glow ?? 1, envMapIntensity: look.env ?? 1,
      clearcoat: look.clearcoat ?? 0, clearcoatRoughness: 0.08, sheen: look.sheen ?? 0, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.45, 0.6, 1),
    });
    const get = (n: string) => { const o = g.scene.getObjectByName(n); if (!o) throw new Error(`${name}.glb has no ${n}`); return o; };
    const dress = (n: string, m: THREE.Material) => get(n).traverse((o) => { if (o instanceof THREE.Mesh) { o.material = m; o.castShadow = o.receiveShadow = true; o.frustumCulled = !(o instanceof THREE.SkinnedMesh); } });
    return { scene: g.scene, material, get, dress };
  };
  const visor = () => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(1, 0.5, 0.035), metalness: 1, roughness: 0.05, envMap: visorEnv, envMapIntensity: 1.05, clearcoat: 0.35, clearcoatRoughness: 0.02 });

  const [astronaut, ship, rocket, rock] = await Promise.all([load("astronaut"), load("ship"), load("rocket"), load("rock")]);
  astronaut.dress("head", astronaut.material({ clearcoat: 1 })); astronaut.dress("body", astronaut.material({ sheen: 0.5, glow: 2.6 })); astronaut.dress("visor", visor());
  rocket.dress("hull", rocket.material({ clearcoat: 0.9, glow: 0 })); rocket.dress("visor", visor());

  // The ship wakes from nose to tail: the glow map only shows up to the point the power has reached.
  const power: Power = { value: 0 }, time = { value: 0 }, toShip = { value: new THREE.Matrix4() }, hull = ship.material({ clearcoat: 0.25, glow: 3.2 });
  hull.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { power, time, toShip });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSelf; uniform mat4 toShip;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSelf = (toShip * modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSelf; uniform float power, time;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float reach = power * 1.35 - (vSelf.x + 5.) / 10.; float cell = fract(sin(dot(floor(vSelf * 3.1), vec3(12.9, 78.2, 37.7))) * 43758.5);
        float on = smoothstep(0., .03, reach), flicker = reach < .22 ? step(.35, fract(time * 7. + cell * 9.)) : 1.; totalEmissiveRadiance *= on * flicker * (.55 + .6 * cell); }`);
  };
  for (const n of ["hull", "ring", "shard"]) ship.dress(n, hull);
  ship.dress("visor", visor());
  const stone = rock.material({ env: 0.7, glow: 0 }); for (const n of ["rock0", "rock1", "rock2"]) rock.dress(n, stone);
  return { astronaut, ship, rocket, rock, power, time, toShip };
}
export type Assets = Awaited<ReturnType<typeof loadAssets>>;

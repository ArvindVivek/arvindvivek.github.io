import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

/** The astronaut, with the textures baked for him alone. `visorEnv` is what his gold visor mirrors. */
export async function loadAstronaut(manager: THREE.LoadingManager, maxAnisotropy: number, visorEnv: THREE.Texture) {
  const images = new THREE.TextureLoader(manager), map = async (kind: string, color: boolean) => { const t = await images.loadAsync(`/space/astronaut-${kind}.webp`); t.flipY = false; t.anisotropy = maxAnisotropy; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const [g, color, orm, normal, glow] = await Promise.all([new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync("/space/astronaut.glb"), map("color", true), map("orm", false), map("normal", false), map("glow", true)]);
  const material = (clearcoat: number, sheen: number, light: number) => new THREE.MeshPhysicalMaterial({ map: color, aoMap: orm, roughnessMap: orm, metalnessMap: orm, normalMap: normal, emissiveMap: glow, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: light, clearcoat, clearcoatRoughness: 0.08, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.45, 0.6, 1) });
  const visor = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(1, 0.5, 0.035), metalness: 1, roughness: 0.05, envMap: visorEnv, envMapIntensity: 1.05, clearcoat: 0.35, clearcoatRoughness: 0.02 });
  const get = (n: string) => { const o = g.scene.getObjectByName(n); if (!o) throw new Error(`astronaut.glb has no ${n}`); return o; };
  const dress = (n: string, m: THREE.Material) => get(n).traverse((o) => { if (o instanceof THREE.Mesh) { o.material = m; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  dress("head", material(1, 0, 1)); dress("body", material(0, 0.5, 2.6)); dress("visor", visor);
  return { scene: g.scene as THREE.Object3D, get };
}

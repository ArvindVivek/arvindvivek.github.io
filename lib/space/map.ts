import * as THREE from "three";

type Three = [number, number, number];
/** Where everything is, in meters. Rotations in degrees, order YXZ (DESIGN.md section 2). `stand` is where a visitor who picks the place by keyboard is flown. */
export type PlaceId = "leviathan" | "needle" | "relay" | "garden" | "gate" | "hole";
export type Place = { name: string; at: Three; turn: Three; radius: number; stand: Three };
export const PLACES: Record<PlaceId, Place> = {
  needle: { name: "Needle", at: [14, -5, -44], turn: [0, -125, 14], radius: 10, stand: [4, 0, -26] },
  leviathan: { name: "Leviathan", at: [-95, 25, -330], turn: [4, 50, -10], radius: 215, stand: [-112, 30, -215] },
  relay: { name: "Relay", at: [300, -30, -430], turn: [12, 30, 8], radius: 14, stand: [284, -24, -402] },
  garden: { name: "Garden", at: [430, 120, -800], turn: [0, -65, 0], radius: 85, stand: [386, 132, -778] },
  gate: { name: "Gate", at: [-1165, 123, -1227], turn: [4, 50, 0], radius: 112, stand: [-905, 103, -1010] },
  hole: { name: "Black hole", at: [1500, 900, -1300], turn: [24, 0, 14], radius: 60, stand: [1180, 745, -1130] },
};
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
/** Toward the sun. One sun lights the whole world. */
export const SUN = new THREE.Vector3(-0.7, 0.62, -0.35).normalize();
export const EDGE = { at: new THREE.Vector3(0, 0, -700), radius: 2300 };
export const HOLE = { radius: 24, feel: 700, lost: 36 };

const rad = THREE.MathUtils.degToRad;
export function setPlace(o: THREE.Object3D, id: PlaceId) { const p = PLACES[id]; o.position.set(...p.at); o.rotation.set(rad(p.turn[0]), rad(p.turn[1]), rad(p.turn[2]), "YXZ"); o.updateMatrixWorld(true); return o; }

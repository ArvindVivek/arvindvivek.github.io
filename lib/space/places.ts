/** Everything you can visit. `at` where it is, `from` where the camera stands, `aim` what it looks at (tall screens: `aimTall`). */
export const PLACE_IDS = ["astronaut", "ship", "rocket", "hole"] as const;
export type PlaceId = (typeof PLACE_IDS)[number];
type Three = [number, number, number];
export type Place = { name: string; act: string; actAgain?: string; hold: boolean; at: Three; turn: Three; from: Three; aim: Three; aimTall: Three; radius: number; lift: number; unit?: number };

export const PLACES: Record<PlaceId, Place> = {
  astronaut: { name: "Astronaut", act: "Say hello", hold: false, at: [0, 0, 0], turn: [0.05, -0.28, -0.16], from: [0, 0.2, 12.4], aim: [0, 0.1, 0], aimTall: [0, 0.05, 0], radius: 1.45, lift: 1 },
  ship: { name: "Lost ship", act: "Wake it up", actAgain: "Let it sleep", hold: false, at: [-14.2, 5.4, -34], turn: [0.25, 0.62, 0.16], from: [-3.5, 2.2, 18.5], aim: [0, -0.2, 0], aimTall: [0, 0, 0], radius: 4.2, lift: 1.7 },
  rocket: { name: "Rocket", act: "Hold, then let go", hold: true, at: [8.6, -3.6, -14], turn: [0.12, 0.2, -0.42], from: [1.2, 0.1, 9.6], aim: [0, -0.35, 0], aimTall: [0, -0.2, 0], radius: 1.5, lift: 1.5 },
  hole: { name: "Black hole", act: "Hold on", hold: true, at: [47, 14, -150], turn: [0.30, 0, -0.34], from: [5, 4, 46], aim: [0, 0, 0], aimTall: [0, 0, 0], radius: 9, lift: 1.4, unit: 2.0 },
};

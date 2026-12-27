import { Quaternion, Vector3 } from "three";
import type { Spec } from "./types";
import { box, coral, gold, ink, paper, teal, turn, type mechanism } from "./mechanisms";

type Deck = ReturnType<typeof mechanism>;
export const sides = [-1, 1];

export function rail(
  { part }: Deck,
  color: string,
  x: number,
  z: number,
  endX: number,
  endZ: number,
) {
  const length = Math.hypot(endX - x, endZ - z);
  const rotation = turn(Math.atan2(endX - x, endZ - z));
  const cx = (x + endX) / 2,
    cz = (z + endZ) / 2;
  part(box(0.016, 0.046, length), color, [cx, 0.022, cz], rotation);
  part(box(0.005, 0.002, length), paper, [cx, 0.046, cz], rotation, undefined, false);
  for (const [px, pz] of [
    [x, z],
    [endX, endZ],
  ])
    part({ kind: "cylinder", radius: 0.008, halfHeight: 0.023 }, color, [px, 0.022, pz]);
}

export function gambit(deck: Deck) {
  deck.part(box(0.072, 0.001, 1.04), ink, [0, 0, 0.88], turn(), undefined, false);
  for (const side of sides) {
    for (let i = 0; i < 7; i++)
      deck.part(
        box(0.008, 0.001, 0.033),
        gold,
        [side * 0.011, 0.001, 0.46 + i * 0.14],
        turn(-side * 0.8),
        undefined,
        false,
      );
    const points = [
      [0.079, 0.29],
      [0.044, 0.48],
      [0.044, 1.3],
      [0.076, 1.42],
    ];
    for (let i = 1; i < points.length; i++)
      rail(
        deck,
        gold,
        side * points[i - 1][0],
        points[i - 1][1],
        side * points[i][0],
        points[i][1],
      );
    rail(deck, teal, side * 0.264, 0.36, side * 0.128, 0.59);
    rail(deck, coral, side * 0.054, 0.68, side * 0.177, 0.9);
    rail(deck, teal, side * 0.264, 1, side * 0.125, 1.24);
    rail(deck, coral, side * 0.054, 1.3, side * 0.145, 1.46);
    rail(deck, teal, side * 0.265, 1.41, side * 0.163, 1.685);
  }
}

export function crossing(deck: Deck) {
  for (const side of sides) {
    const color = side < 0 ? teal : coral;
    rail(deck, color, -0.006, 0.27, side * 0.12, 0.55);
    rail(deck, color, side * 0.12, 0.55, side * 0.028, 0.8);
    rail(deck, color, side * 0.265, 0.59 + side * 0.082, side * 0.045, 0.93 + side * 0.042);
    rail(deck, color, 0.006, 1.125, -side * 0.13, 1.29);
    rail(deck, color, -side * 0.265, 1.26, -side * 0.08, 1.59);
    for (let i = 0; i < 9; i++)
      deck.part(
        box(0.012, 0.001, 0.039),
        color,
        [side * (0.164 - 0.041 * i), 0, 0.655 + i * 0.069],
        turn(-side * 0.536),
        undefined,
        false,
      );
  }
}

export const bobRadius = 0.036;
export const stringLength = 0.185;
export function cradleFrames(specs: readonly Spec[]) {
  return specs
    .flatMap((spec) => spec.colliders.filter((c) => c.cradle))
    .map((beam) => {
      const rotation = new Quaternion(...beam.rotation);
      const pivot = new Vector3(...beam.position);
      const bobs = [-1, 0, 1].map((i) => {
        const offset = i * bobRadius * 2;
        const position = new Vector3(offset, -stringLength, 0)
          .applyQuaternion(rotation)
          .add(pivot)
          .toArray();
        return { offset, position, rotation: beam.rotation };
      });
      return { beam, bobs };
    });
}

const cradles: [number, number][] = [
  [-0.06, 0.51],
  [0.06, 0.91],
  [-0.06, 1.31],
];
export function newton(deck: Deck, width = 0.54) {
  for (const [x, z] of cradles) {
    const y = stringLength + bobRadius + 0.002;
    deck.part(box(0.34, 0.012, 0.014), ink, [x, y, z]);
    const beam = deck.colliders.length - 1;
    deck.colliders[beam] = { ...deck.colliders[beam], cradle: true };
    for (const side of sides) {
      const post = side * (width / 2 + 0.006);
      const edge = x + side * 0.17;
      deck.part(box(Math.abs(post - edge), 0.012, 0.014), ink, [(post + edge) / 2, y, z]);
      deck.part(box(0.012, y, 0.014), teal, [post, y / 2, z]);
      deck.part(box(0.028, 0.017, 0.028), gold, [post, y, z]);
    }
  }
}

export function whirlpool(deck: Deck) {
  const { part } = deck;
  const center = 0.91;
  for (const side of sides) {
    rail(deck, teal, side * 0.264, 0.33, side * 0.138, 0.63);
    rail(deck, teal, side * 0.264, 1.15, side * 0.098, 1.46);
  }
  part(
    { kind: "cylinder", radius: 0.25, halfHeight: 0.006 },
    ink,
    [0, -0.00585, center],
    turn(),
    (t) => ({
      position: [0, -0.00585, center],
      rotation: turn(3.4 * t),
    }),
  );
  part({ kind: "cylinder", radius: 0.051, halfHeight: 0.032 }, gold, [0, 0.032, center]);
  for (let arm = 0; arm < 3; arm++) {
    for (let i = 0; i < 4; i++) {
      const radius = 0.09 + i * 0.032;
      const color = [teal, coral, gold][arm];
      part(box(0.048, 0.055, 0.015), color, [0, 0, center], turn(), (t) => {
        const a = (arm * Math.PI * 2) / 3 + 3.4 * t - i * 0.17;
        return {
          position: [radius * Math.cos(a), 0.028, center - radius * Math.sin(a)],
          rotation: turn(a - 0.54),
        };
      });
    }
  }
}

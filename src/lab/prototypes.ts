import { roadmap } from "./roadmap";
import type { Spec } from "../modules/types";
import {
  LENGTH,
  box,
  turn,
  coral,
  gold,
  teal,
  ink,
  paper,
  mechanism,
  whirligig,
  wreckingBells,
  undertow,
} from "../modules/mechanisms";
export { LENGTH } from "../modules/mechanisms";
export const COUNT = 12;

function track() {
  const deck = mechanism();
  const { part, visuals, colliders, step } = deck;
  part(box(0.54, 0.045, LENGTH), "#91b4c4", [0, -0.0225, 0.9]);
  part(box(0.58, 0.042, LENGTH + 0.025), ink, [0, -0.063, 0.9], turn(), undefined, false);
  part(box(0.54, 0.067, 0.018), ink, [0, 0.025, 0.009]);
  for (const side of [-1, 1]) {
    part(box(0.018, 0.067, LENGTH), ink, [side * 0.279, 0.025, 0.9]);
    for (let i = 0; i < 24; i++)
      part(
        box(0.019, 0.006, 0.075),
        i % 2 ? paper : coral,
        [side * 0.279, 0.061, (i + 0.5) * 0.075],
        turn(),
        undefined,
        false,
      );
    part(box(0.005, 0.001, 1.8), paper, [side * 0.247, 0, 0.9], turn(), undefined, false);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 16; i++)
      part(
        box(0.032, 0.001, 0.032),
        (i + j) % 2 ? ink : paper,
        [(i - 7.5) * 0.032, 0, 1.705 + j * 0.032],
        turn(),
        undefined,
        false,
      );
  return {
    ...deck,
    finish() {
      const spec: Spec = {
        visuals,
        colliders,
        footprint: {
          cells: [],
          entry: { position: [0, 0, 0], tangent: [0, 0, 1], up: [0, 1, 0] },
          exit: { position: [0, 0, LENGTH], tangent: [0, 0, 1], up: [0, 1, 0] },
          route: [
            [0, 0, 0],
            [0, 0, LENGTH],
          ],
          bounds: { min: [-0.3, -0.15, 0], max: [0.3, 0.33, LENGTH] },
        },
      };
      return { spec, step };
    },
  };
}

export const prototypes = [
  ...roadmap.map(({ assemble, ...info }) => ({
    ...info,
    build() {
      const deck = track();
      assemble(deck);
      return deck.finish();
    },
  })),
  {
    name: "Whirligig",
    title: "Catch the tailwind",
    description:
      "Three turnstiles spin in opposite directions. Catch a trailing blade for a push or get swept into the next lane.",
    build() {
      const deck = track();
      whirligig(deck);
      return deck.finish();
    },
  },
  {
    name: "Photo Finish",
    title: "Beat the shutters",
    description:
      "Three banks of gates open in sequence. A clear lane can close just as the leaders arrive, giving the back row a chance.",
    build() {
      const { part, finish } = track();
      for (let row = 0; row < 3; row++) {
        const z = 0.47 + row * 0.46;
        for (let lane = 0; lane < 5; lane++) {
          const x = (lane - 2) * 0.106;
          part(box(0.099, 0.074, 0.024), [teal, gold, coral][row], [x, 0, z], turn(), (t) => ({
            position: [x, 0.036 + 0.045 * (1 + Math.sin(t * 5 + lane * 1.65 + row * 2)), z],
            rotation: turn(),
          }));
        }
        for (const x of [-0.263, 0.263]) part(box(0.014, 0.174, 0.027), ink, [x, 0.087, z]);
        part(box(0.54, 0.012, 0.027), ink, [0, 0.18, z]);
      }
      return finish();
    },
  },
  {
    name: "Cloud Nine",
    title: "Take the high road",
    description:
      "Two staggered sets of ski jumps launch the pack over low bumpers. The flat lanes stay quick until the landing zone fills up.",
    build() {
      const { part, finish } = track();
      for (const [x, z] of [
        [-0.166, 0.51],
        [0.166, 0.51],
        [0, 1.11],
      ]) {
        part(box(0.15, 0.016, 0.23), gold, [x, 0.021, z], turn(0, -0.26));
        part(box(0.15, 0.038, 0.036), coral, [x, 0.019, z + 0.096]);
        for (const side of [-1, 1])
          part({ kind: "cylinder", radius: 0.024, halfHeight: 0.028 }, teal, [
            x + side * 0.09,
            0.028,
            z + 0.235,
          ]);
      }
      return finish();
    },
  },
  {
    name: "Wrecking Bells",
    title: "Slip past the swing",
    description:
      "Four pairs of low-swinging bells sweep both sides of the track. A sideways hit can open a lane for the back row.",
    build() {
      const deck = track();
      wreckingBells(deck, 0.54);
      return deck.finish();
    },
  },
  {
    name: "The Undertow",
    title: "Surf a moving reef",
    description:
      "A diagonal wave of pistons rises through the deck. Ride over a sinking row or bounce off a crest into another lane.",
    build() {
      const deck = track();
      undertow(deck);
      return deck.finish();
    },
  },
];
export type Prototype = ReturnType<(typeof prototypes)[number]["build"]>;
